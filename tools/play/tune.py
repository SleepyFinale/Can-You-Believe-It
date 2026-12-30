"""Tune the settings of the strong computer player by letting many versions of it play the same games.

    python tools/play/tune.py --versions 12 --out tune.json

Successive halving: every version plays a few games, the better part plays more games on new seeds, and so on. The
default settings always stay in, and every version plays the same seeds from both seats, so results are compared pair by
pair. Picking the best of many flatters it, so at the end the winner meets the default again on seeds nobody has played:
only that last line says whether it is really better. The seeds used here (from --seed on) must
not be used again to measure how strong the player is.
"""
import argparse
import json
import random
import statistics as st
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import arena  # noqa: E402

# setting: (smallest, largest). Drawn evenly on a log scale around the default.
SPACE = {"loss": (0.4, 1.5), "least": (0.2, 2.0), "ground": (1, 8), "prize": (0.1, 1.0), "risk": (0.3, 1.6), "dare": (0.4, 1.2), "bold": (0.7, 1.8), "far": (25, 90),
         "seize": (1.5, 5), "hold": (0.3, 2), "trust": (0.1, 0.8), "garrison": (0.15, 0.7), "thirst": (0.8, 2.5), "base": (6, 40)}
GAMES = [("campaign", 24), ("italian-campaign", 12), ("graziani", 0), ("crusader", 0)]


def worth(r, seat, scenario):
    """One number for a game: Victory Points first, and what is left of both armies, which is less a matter of luck."""
    sign, scale = (1 if seat == "cw" else -1), {"campaign": 150, "italian-campaign": 60, "graziani": 40, "crusader": 15}[scenario]
    cw, ax = r["toe"]["cw"], r["toe"]["ax"]
    return sign * (max(-3, min(3, r["margin"] / scale)) + 2 * (cw - ax) / max(1, cw + ax))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--versions", type=int, default=12)
    ap.add_argument("--seed", type=int, default=1000)
    ap.add_argument("--threads", type=int, default=20)
    ap.add_argument("--proof", type=int, default=6, help="new seeds for the last comparison")
    ap.add_argument("--out", default="tune.json")
    ap.add_argument("--foe", default="simple")
    a = ap.parse_args()
    rnd = random.Random(a.seed)
    defaults = {k: float(v) for k, v in json.loads(Path(__file__).with_name("strong.json").read_text()).items()} if Path(__file__).with_name("strong.json").exists() else {}
    versions = [{}]
    while len(versions) < a.versions:
        keys = rnd.sample(sorted(SPACE), 5)
        versions.append({k: round(SPACE[k][0] * (SPACE[k][1] / SPACE[k][0]) ** rnd.random(), 3) for k in keys} | {k: v for k, v in defaults.items() if k not in keys})
    results, alive, seed, best = {i: {} for i in range(len(versions))}, list(range(len(versions))), a.seed, 0
    for rnd_no, seeds in enumerate((1, 2, 3, a.proof)):
        last = rnd_no == 3
        if last:
            if best == 0:
                print("no version did better than the default settings")
                return
            alive, results = [0, best], {0: {}, best: {}}
        jobs = []
        for s in range(seed, seed + seeds):
            for sc, to in GAMES:
                for seat in ("cw", "ax"):
                    for i in alive:
                        j = {"seed": s, "scenario": sc, "to": to, "cw": arena.player(a.foe), "ax": arena.player(a.foe), "v": i, "seat": seat}
                        j[seat] = {"name": "strong", "set": versions[i]}
                        jobs.append(j)
        seed += seeds

        def done(r):
            j = r["job"]
            if not r.get("error"):
                results[j["v"]][(j["seed"], j["scenario"], j["seat"])] = worth(r, j["seat"], j["scenario"])
            else:
                results[j["v"]][(j["seed"], j["scenario"], j["seat"])] = -5
                print("failed, counted as a heavy defeat:", j["v"], j["scenario"], r["error"][:200])
        arena.play(jobs, a.threads, 60, done)
        for i in alive:
            if len(results[i]) < len(results[0]) or not results[i]:
                print(f"version {i}: only {len(results[i])} games came back")
        table = []
        for i in alive:
            pairs = [results[i][k] - results[0][k] for k in results[i] if k in results[0]]
            table.append((st.mean(pairs) if pairs else -9, (st.stdev(pairs) / len(pairs) ** 0.5) if len(pairs) > 1 else 0, len(pairs), i))
        table.sort(reverse=True)
        print(f"{'proof on new seeds' if last else f'round {rnd_no + 1}'}, {len(jobs)} games: gain over the default settings")
        for m, e, n, i in table:
            print(f"  {m:+.2f} +- {e:.2f} n{n} {json.dumps(versions[i])}")
        sys.stdout.flush()
        best = table[0][3]
        alive = sorted({0, *[i for _, _, _, i in table[: max(2, len(table) // 3)]]})
        Path(a.out).write_text(json.dumps([{"gain": m, "se": e, "games": n, "set": versions[i]} for m, e, n, i in table], indent=1))


if __name__ == "__main__":
    main()
