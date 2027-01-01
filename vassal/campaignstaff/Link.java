package campaignstaff;

import VASSAL.build.AbstractConfigurable;
import VASSAL.build.Buildable;
import VASSAL.build.GameModule;
import VASSAL.build.module.Chatter;
import VASSAL.build.module.GameComponent;
import VASSAL.build.module.GameState;
import VASSAL.build.module.Map;
import VASSAL.build.module.ModuleExtension;
import VASSAL.build.module.documentation.HelpFile;
import VASSAL.build.widget.PieceSlot;
import VASSAL.command.AddPiece;
import VASSAL.command.ChangeTracker;
import VASSAL.command.Command;
import VASSAL.command.NullCommand;
import VASSAL.command.RemovePiece;
import VASSAL.counters.Decorator;
import VASSAL.counters.GamePiece;
import VASSAL.counters.KeyBuffer;
import VASSAL.counters.Labeler;
import VASSAL.counters.PieceCloner;
import VASSAL.counters.Stack;
import java.awt.Frame;
import java.awt.Point;
import java.awt.Window;
import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import javax.swing.SwingUtilities;

/**
 * Lets Campaign Staff, open in a browser on this computer, see where the counters are, move them and show one.
 * It listens on this computer only and answers no web page from elsewhere. Built by tools/build_vassal_link.py with the
 * small compiler inside VASSAL, which knows no lambdas and little of generics.
 *
 * GET /hello, GET /pieces; POST /show with "piece-id" or "x y"; POST /do with lines, their fields parted by tabs:
 * "put id map x y text", "new counter map x y text", "gone id". The text is a marker's label and may be empty.
 */
public class Link extends AbstractConfigurable implements Runnable {
  private static final String MODULE = "Campaign for North Africa", BOARD = "Main Map", ID = "cstaff";
  private static final int LIMIT = 1 << 18;
  private ServerSocket socket;

  public void addTo(Buildable parent) {
    GameModule g = GameModule.getGameModule();
    if (!MODULE.equals(g.getAttributeValueString("name"))) return;            // a plugin is loaded with every module
    SwingUtilities.invokeLater(new Runnable() { public void run() { leaveSavesAlone(); } });       // once VASSAL has finished adding it
    try {
      socket = new ServerSocket(Integer.getInteger("campaignstaff.port", 8147).intValue(), 20, InetAddress.getByName("127.0.0.1"));
      Thread t = new Thread(this, "campaign-staff-link");
      t.setDaemon(true);
      t.start();
      g.warn("Campaign Staff can link to this window");
    }
    catch (IOException e) {
      g.warn("Campaign Staff cannot link to this window. Is another VASSAL window open?");
    }
  }

  /** VASSAL notes every plugin in saved games and tells others that they lack it. This one changes nothing in the game, so it takes itself off that list. */
  private static void leaveSavesAlone() {
    GameState s = GameModule.getGameModule().getGameState();
    for (Iterator i = new ArrayList(s.getGameComponents()).iterator(); i.hasNext();) {
      Object c = i.next();
      if (c instanceof ModuleExtension && ID.equals(((ModuleExtension) c).getExtensionId())) s.removeGameComponent((GameComponent) c);
    }
  }

  public void removeFrom(Buildable parent) {
    try { if (socket != null) socket.close(); } catch (IOException e) { /* closing anyway */ }
  }

  public void run() {
    while (!socket.isClosed()) {
      try {
        final Socket s = socket.accept();
        Thread t = new Thread(new Runnable() {                                 // browsers also open connections they do not use yet
          public void run() {
            try { try { serve(s); } finally { s.close(); } }
            catch (Exception e) { /* one bad request must not end the link */ }
          }
        }, "campaign-staff-request");
        t.setDaemon(true);
        t.start();
      }
      catch (IOException e) { /* closed, or one connection failed */ }
    }
  }

  private void serve(Socket s) throws Exception {
    s.setSoTimeout(3000);
    BufferedReader in = new BufferedReader(new InputStreamReader(s.getInputStream(), "ISO-8859-1"));
    String first = in.readLine();
    if (first == null) return;
    String origin = "", host = "";
    int length = 0;
    for (String l = in.readLine(); l != null && l.length() > 0; l = in.readLine()) {
      int i = l.indexOf(':');
      if (i < 0) continue;
      String k = l.substring(0, i).toLowerCase(), v = l.substring(i + 1).trim();
      if (k.equals("origin")) origin = v;
      else if (k.equals("host")) host = v;
      else if (k.equals("content-length")) length = Integer.parseInt(v);
    }
    // Only pages served from this computer: not other web sites, and not a site whose name was pointed at this computer.
    boolean ours = host.matches("(127\\.0\\.0\\.1|localhost)(:\\d+)?") && origin.matches("http://(localhost|127\\.0\\.0\\.1)(:\\d+)?") && length >= 0 && length <= LIMIT;
    String out = "{\"error\":\"refused\"}";
    if (ours) {
      char[] body = new char[length];
      for (int n = 0; n < length;) { int k = in.read(body, n, length - n); if (k < 0) return; n += k; }
      String[] w = first.split(" ");
      out = w[0].equals("OPTIONS") ? "" : onScreenThread(w[0] + " " + w[1], new String(new String(body).getBytes("ISO-8859-1"), "UTF-8"));
    }
    byte[] b = out.getBytes("UTF-8");
    String head = "HTTP/1.1 " + (ours ? "200 OK" : "403 Forbidden") + "\r\nContent-Type: application/json; charset=utf-8\r\nCache-Control: no-store\r\nContent-Length: " + b.length + "\r\nConnection: close\r\n";
    if (ours) head += "Access-Control-Allow-Origin: " + origin + "\r\nAccess-Control-Allow-Methods: GET, POST\r\nAccess-Control-Allow-Headers: content-type\r\nAccess-Control-Allow-Private-Network: true\r\n";
    OutputStream o = s.getOutputStream();
    o.write((head + "\r\n").getBytes("UTF-8"));
    o.write(b);
    o.flush();
  }

  /** Counters may only be touched on the screen's own thread. */
  private String onScreenThread(final String what, final String body) throws Exception {
    final String[] answer = new String[1];
    SwingUtilities.invokeAndWait(new Runnable() {
      public void run() {
        try { answer[0] = act(what, body); }
        catch (Exception e) { answer[0] = "{\"error\":" + quote(String.valueOf(e)) + "}"; }
      }
    });
    return answer[0];
  }

  private String act(String what, String body) {
    GameModule g = GameModule.getGameModule();
    boolean open = g.getGameState().isGameStarted();
    if (what.equals("GET /hello")) return "{\"link\":2,\"version\":" + quote(g.getAttributeValueString("version")) + ",\"open\":" + open + "}";
    if (!open) return "{\"error\":\"no game\"}";
    Map board = map(BOARD);
    if (board == null) return "{\"error\":\"no map\"}";
    if (what.equals("GET /pieces")) return pieces(g);
    if (what.equals("POST /do")) return perform(g, body);
    if (what.equals("POST /show")) return show(g, board, body.trim());
    return "{\"error\":\"unknown request\"}";
  }

  private static String label(GamePiece p) { return Decorator.getInnermost(p).getName(); }

  private static Map map(String name) {
    for (Iterator i = Map.getMapList().iterator(); i.hasNext();) { Map m = (Map) i.next(); if (name.equals(m.getMapName())) return m; }
    return null;
  }

  /** The text a player can write on a marker. */
  private static Labeler labeler(GamePiece p) { return (Labeler) Decorator.getDecorator(Decorator.getOutermost(p), Labeler.class); }

  private static String text(GamePiece p) { Labeler l = labeler(p); return l == null || l.getLabel() == null ? "" : l.getLabel(); }

  private String pieces(GameModule g) {
    StringBuffer b = new StringBuffer("{\"pieces\":[");
    boolean any = false;
    for (Iterator i = g.getGameState().getAllPieces().iterator(); i.hasNext();) {
      GamePiece p = (GamePiece) i.next();
      if (p instanceof Stack || p.getMap() == null) continue;
      if (any) b.append(',');
      any = true;
      b.append('[').append(quote(p.getId())).append(',').append(quote(label(p))).append(',').append(quote(p.getMap().getMapName())).append(',').append(p.getPosition().x).append(',').append(p.getPosition().y).append(',').append(quote(text(p))).append(']');
    }
    return b.append("]}").toString();
  }

  /** Moves, places and removes counters as if by hand: marked as moved, with lines in the chat, and all one step for VASSAL's Undo.
   *  Answers with [number of the line, id, map, x, y] for each line that was carried out. */
  private String perform(GameModule g, String body) {
    Command all = new NullCommand();
    StringBuffer b = new StringBuffer("{\"done\":[");
    LinkedHashMap told = new LinkedHashMap();
    String[] lines = body.split("\n");
    int n = 0;
    for (int i = 0; i < lines.length; i++) {
      String[] w = lines[i].split("\t", -1);
      boolean fresh = w[0].equals("new");
      GamePiece p = null;
      Map to = null;
      Point at = null;
      if (w[0].equals("gone") && w.length == 2) {
        p = g.getGameState().getPieceForId(w[1]);
        if (p == null || p instanceof Stack || p.getMap() == null) continue;
        tell(told, " is taken off [" + place(p.getMap(), p.getPosition()) + "]", p);
        Map from = p.getMap();
        KeyBuffer.getBuffer().remove(p);
        Command c = new RemovePiece(p);
        c.execute();
        all = all.append(c);
        from.repaint();
      }
      else if ((fresh || w[0].equals("put")) && w.length == 6) {
        to = map(w[2]);
        if (to == null) continue;
        p = fresh ? copy(g, w[1]) : g.getGameState().getPieceForId(w[1]);
        if (p == null || p instanceof Stack || !fresh && p.getMap() == null) continue;
        at = new Point(Integer.parseInt(w[3]), Integer.parseInt(w[4]));
        if (BOARD.equals(w[2])) at = to.snapTo(at);
        String clean = w[5].replaceAll("[<>$|]", "");
        if (fresh) {
          if (clean.length() > 0 && labeler(p) != null) labeler(p).setLabel(clean);
          g.getGameState().addPiece(p);
          all = all.append(new AddPiece(p));
          all = all.append(to.placeOrMerge(p, at));
          tell(told, " is placed at [" + place(to, at) + "]", p);
        }
        else {
          if (clean.length() > 0 && labeler(p) != null && !clean.equals(text(p))) {
            ChangeTracker k = new ChangeTracker(p);
            labeler(p).setLabel(clean);
            all = all.append(k.getChangeCommand());
          }
          Map from = p.getMap();
          if (from != to || !p.getPosition().equals(at)) {
            tell(told, " moves from [" + place(from, p.getPosition()) + "] to [" + place(to, at) + "]", p);
            Command c = p.prepareMove(new NullCommand(), true);
            c = c.append(to.placeOrMerge(p, at));
            all = all.append(p.finishMove(c, true, true));
          }
          if (from != to) from.repaint();
        }
        to.repaint();
      }
      else continue;
      if (n++ > 0) b.append(',');
      b.append('[').append(i).append(',').append(quote(p.getId())).append(',').append(quote(to == null ? "" : p.getMap().getMapName())).append(',').append(p.getPosition().x).append(',').append(p.getPosition().y).append(']');
    }
    for (Iterator i = told.entrySet().iterator(); i.hasNext();) {
      java.util.Map.Entry e = (java.util.Map.Entry) i.next();
      String names = e.getValue().toString();
      Command t = new Chatter.DisplayText(g.getChatter(), "* " + names.substring(1, names.length() - 1) + e.getKey() + " *");
      t.execute();
      all = all.append(t);
    }
    if (n > 0) g.sendAndLog(all);
    return b.append("]}").toString();
  }

  private static String place(Map m, Point at) { return BOARD.equals(m.getMapName()) ? m.locationName(at) : m.getMapName(); }

  private static void tell(LinkedHashMap told, String what, GamePiece p) {
    List names = (List) told.get(what);
    if (names == null) { names = new ArrayList(); told.put(what, names); }
    names.add(label(p) + (label(p).indexOf(" m") > 0 && text(p).length() > 0 && !text(p).equals("??") ? " " + text(p).replaceAll("[<>&]", "") : ""));
  }

  /** A new counter from the module's box of counters. */
  private static GamePiece copy(GameModule g, String name) {
    for (Iterator i = g.getAllDescendantComponentsOf(PieceSlot.class).iterator(); i.hasNext();) {
      PieceSlot s = (PieceSlot) i.next();
      if (name.equals(s.getConfigureName())) return PieceCloner.getInstance().clonePiece(s.getPiece());
    }
    return null;
  }

  private String show(GameModule g, Map board, String body) {
    String[] w = body.split(" ");
    Point at;
    if (w.length == 2) at = new Point(Integer.parseInt(w[0]), Integer.parseInt(w[1]));
    else {
      GamePiece p = g.getGameState().getPieceForId(body);
      if (p == null || p.getMap() != board) return "{\"error\":\"not on the map\"}";
      at = p.getPosition();
      KeyBuffer.getBuffer().clear();
      if (p.getParent() != null && p.getParent().getPieceCount() > 1) p.getParent().setExpanded(true);
      KeyBuffer.getBuffer().add(p);
    }
    Window f = SwingUtilities.getWindowAncestor(board.getView());
    if (f instanceof Frame && (((Frame) f).getExtendedState() & Frame.ICONIFIED) != 0) ((Frame) f).setExtendedState(((Frame) f).getExtendedState() & ~Frame.ICONIFIED);
    if (f != null) f.toFront();
    board.centerAt(at);
    board.repaint();
    return "{\"shown\":true}";
  }

  private static String quote(String s) {
    StringBuffer b = new StringBuffer("\"");
    for (int i = 0; s != null && i < s.length(); i++) {
      char c = s.charAt(i);
      if (c == '"' || c == '\\') b.append('\\').append(c);
      else if (c < ' ') b.append(' ');
      else b.append(c);
    }
    return b.append('"').toString();
  }

  public String[] getAttributeNames() { return new String[0]; }
  public String[] getAttributeDescriptions() { return new String[0]; }
  public Class[] getAttributeTypes() { return new Class[0]; }
  public void setAttribute(String key, Object value) { }
  public String getAttributeValueString(String key) { return null; }
  public Class[] getAllowableConfigureComponents() { return new Class[0]; }
  public HelpFile getHelpFile() { return null; }
}
