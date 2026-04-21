import { useCallback, useEffect, useRef, useState } from "react";
import { useBreadcrumbs } from "../context/BreadcrumbContext";
import { Button } from "@/components/ui/button";
import { cn } from "../lib/utils";
import { Dice6 } from "lucide-react";

const GAME_STYLES = `
@keyframes wild-spin {
  0%   { transform: perspective(280px) rotateX(0deg)   rotateY(0deg)   scale(1); }
  25%  { transform: perspective(280px) rotateX(210deg) rotateY(105deg) scale(0.82); }
  50%  { transform: perspective(280px) rotateX(420deg) rotateY(210deg) scale(0.78); }
  75%  { transform: perspective(280px) rotateX(585deg) rotateY(295deg) scale(0.84); }
  100% { transform: perspective(280px) rotateX(720deg) rotateY(360deg) scale(1); }
}
@keyframes wild-confetti-fall {
  0%   { transform: translateY(-40px) rotateZ(0deg);   opacity: 1; }
  100% { transform: translateY(110vh)  rotateZ(680deg); opacity: 0; }
}
@keyframes wild-pulse-green {
  0%, 100% { box-shadow: 0 0 14px 2px rgba(52,211,153,0.5); }
  50%       { box-shadow: 0 0 28px 6px rgba(52,211,153,0.9); }
}
@keyframes wild-die-pop {
  0%   { transform: scale(0.75); opacity: 0; }
  60%  { transform: scale(1.06); }
  100% { transform: scale(1);    opacity: 1; }
}
.wild-pulse-green { animation: wild-pulse-green 1.4s ease-in-out infinite; }
.wild-die-pop     { animation: wild-die-pop 0.25s ease-out forwards; }
.wild-confetti-piece {
  position: fixed;
  pointer-events: none;
  z-index: 9999;
  animation: wild-confetti-fall linear forwards;
}
`;

type GamePhase = "idle" | "rolling" | "waiting" | "finished";

interface RollRecord {
  values: number[];
  points: number;
  hasWild: boolean;
}

const PIPS: Record<number, [number, number][]> = {
  1: [[50, 50]],
  2: [[28, 28], [72, 72]],
  3: [[28, 28], [50, 50], [72, 72]],
  4: [[28, 28], [72, 28], [28, 72], [72, 72]],
  5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]],
  6: [[28, 22], [72, 22], [28, 50], [72, 50], [28, 78], [72, 78]],
};

function Die({
  value,
  isWild,
  spinning,
  spinDelay,
  revealed,
}: {
  value: number | null;
  isWild: boolean;
  spinning: boolean;
  spinDelay: number;
  revealed: boolean;
}) {
  const pips = value !== null ? (PIPS[value] ?? []) : [];

  return (
    <div
      className={cn(
        "relative w-[72px] h-[72px] rounded-xl border-2 select-none",
        spinning && "bg-primary/20 border-primary/40",
        !spinning && value === null && "bg-card border-border",
        !spinning && value !== null && isWild && "bg-emerald-950 border-emerald-500 wild-pulse-green",
        !spinning && value !== null && !isWild && "bg-amber-950 border-amber-500 shadow-[0_0_14px_rgba(251,191,36,0.45)]",
        revealed && "wild-die-pop",
      )}
      style={
        spinning
          ? { animation: `wild-spin 0.68s cubic-bezier(0.4, 0, 0.6, 1) ${spinDelay}ms both` }
          : undefined
      }
    >
      {!spinning && value === null && (
        <div className="absolute inset-0 flex items-center justify-center">
          <Dice6 className="h-7 w-7 text-muted-foreground/25" />
        </div>
      )}
      {!spinning &&
        value !== null &&
        pips.map(([x, y], i) => (
          <div
            key={i}
            className={cn(
              "absolute w-[13px] h-[13px] rounded-full -translate-x-1/2 -translate-y-1/2",
              isWild ? "bg-emerald-400" : "bg-amber-400",
            )}
            style={{ left: `${x}%`, top: `${y}%` }}
          />
        ))}
    </div>
  );
}

const CONFETTI_COLORS = [
  "#f59e0b", "#10b981", "#3b82f6", "#ec4899",
  "#8b5cf6", "#ef4444", "#14b8a6", "#f97316",
];

function Confetti() {
  const pieces = useRef(
    Array.from({ length: 72 }, (_, i) => ({
      id: i,
      left: Math.random() * 100,
      delay: Math.random() * 1.8,
      duration: 2.4 + Math.random() * 2.4,
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      size: 7 + Math.random() * 9,
      isCircle: Math.random() > 0.45,
    })),
  ).current;

  return (
    <div className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
      {pieces.map((p) => (
        <div
          key={p.id}
          className="wild-confetti-piece"
          style={{
            left: `${p.left}%`,
            top: 0,
            width: p.isCircle ? p.size : p.size * 1.6,
            height: p.size,
            borderRadius: p.isCircle ? "50%" : "2px",
            backgroundColor: p.color,
            animationDuration: `${p.duration}s`,
            animationDelay: `${p.delay}s`,
          }}
        />
      ))}
    </div>
  );
}

function rollDice(n: number): number[] {
  return Array.from({ length: n }, () => Math.floor(Math.random() * 6) + 1);
}

function dieScore(v: number) {
  return v === 1 ? 11 : v;
}

export function WildDice() {
  const { setBreadcrumbs } = useBreadcrumbs();

  const [phase, setPhase] = useState<GamePhase>("idle");
  const [numDice, setNumDice] = useState(3);
  const [currentDice, setCurrentDice] = useState<number[]>([]);
  const [history, setHistory] = useState<RollRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [confetti, setConfetti] = useState(false);
  const [spinKey, setSpinKey] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setBreadcrumbs([{ label: "Wild Dice" }]);
  }, [setBreadcrumbs]);

  useEffect(() => {
    const el = document.createElement("style");
    el.id = "wild-dice-css";
    el.textContent = GAME_STYLES;
    document.head.appendChild(el);
    return () => document.getElementById("wild-dice-css")?.remove();
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const spin = useCallback(() => {
    if (phase === "rolling") return;
    setPhase("rolling");
    setRevealed(false);
    setSpinKey((k) => k + 1);
    if (timerRef.current) clearTimeout(timerRef.current);

    timerRef.current = setTimeout(() => {
      const values = rollDice(numDice);
      const hasWild = values.includes(1);
      const points = values.reduce((s, v) => s + dieScore(v), 0);

      setCurrentDice(values);
      setHistory((h) => [...h, { values, points, hasWild }]);
      setTotal((t) => t + points);
      setRevealed(true);

      if (hasWild) {
        setPhase("waiting");
      } else {
        setPhase("finished");
        setConfetti(true);
        timerRef.current = setTimeout(() => setConfetti(false), 5200);
      }
    }, 750);
  }, [phase, numDice]);

  const reset = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setPhase("idle");
    setCurrentDice([]);
    setHistory([]);
    setTotal(0);
    setConfetti(false);
    setRevealed(false);
  }, []);

  const spinning = phase === "rolling";
  const finished = phase === "finished";
  const idle = phase === "idle";
  const lastRoll = history[history.length - 1];
  const diceCount = spinning ? numDice : currentDice.length || numDice;

  return (
    <div className="max-w-xl mx-auto py-4 space-y-4">
      {confetti && <Confetti />}

      <div className="text-center">
        <h1 className="text-2xl font-bold tracking-tight">Wild Dice</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Roll 1s to keep going — each wild die scores 11 points!
        </p>
      </div>

      {/* Main card */}
      <div className="rounded-xl border border-border bg-card p-6 space-y-5">

        {/* Dice count slider */}
        {(idle || finished) && (
          <div className="space-y-2">
            <div className="flex justify-between text-sm">
              <span className="font-medium">Number of Dice</span>
              <span className="font-bold tabular-nums">{numDice}</span>
            </div>
            <input
              type="range"
              min={3}
              max={6}
              value={numDice}
              onChange={(e) => setNumDice(Number(e.target.value))}
              className="w-full h-2 cursor-pointer accent-primary rounded-full"
            />
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>3 — safer</span>
              <span>6 — risky!</span>
            </div>
          </div>
        )}

        {/* Dice display */}
        <div
          key={spinKey}
          className="flex justify-center items-center gap-3 flex-wrap min-h-[80px]"
        >
          {Array.from({ length: diceCount }, (_, i) => {
            const val = spinning ? null : (currentDice[i] ?? null);
            return (
              <Die
                key={i}
                value={val}
                isWild={val === 1}
                spinning={spinning}
                spinDelay={i * 60}
                revealed={revealed}
              />
            );
          })}
        </div>

        {/* Roll result message */}
        {!idle && !spinning && currentDice.length > 0 && (
          <div className="text-center text-sm space-y-0.5">
            {finished ? (
              <p className="font-semibold text-amber-400">🎉 Game complete!</p>
            ) : (
              <p className="font-semibold text-emerald-400">Wild roll! Keep going...</p>
            )}
            <p className="text-muted-foreground text-xs">
              +{lastRoll?.points ?? 0} pts this roll
            </p>
          </div>
        )}

        {/* Score */}
        <div className="flex justify-center gap-10">
          <div className="text-center">
            <div className="text-3xl font-bold tabular-nums">{total}</div>
            <div className="text-[10px] text-muted-foreground uppercase tracking-widest mt-0.5">
              Score
            </div>
          </div>
          {history.length > 0 && (
            <div className="text-center">
              <div className="text-3xl font-bold tabular-nums text-muted-foreground">
                {history.length}
              </div>
              <div className="text-[10px] text-muted-foreground uppercase tracking-widest mt-0.5">
                Rolls
              </div>
            </div>
          )}
        </div>

        {/* Action buttons */}
        <div className="flex justify-center gap-3">
          {(idle || phase === "waiting") && (
            <Button
              size="lg"
              onClick={spin}
              disabled={spinning}
              className="min-w-32"
            >
              <Dice6 className="h-4 w-4 mr-2" />
              {idle ? "Spin!" : "Spin Again!"}
            </Button>
          )}
          {finished && (
            <Button size="lg" onClick={reset} className="min-w-32">
              New Game
            </Button>
          )}
          {!idle && !finished && (
            <Button
              variant="ghost"
              size="sm"
              onClick={reset}
              className="text-muted-foreground text-xs"
            >
              New Game
            </Button>
          )}
        </div>
      </div>

      {/* Roll history */}
      {history.length > 0 && (
        <div className="rounded-xl border border-border bg-card p-4 space-y-3">
          <h2 className="text-[10px] font-semibold text-muted-foreground uppercase tracking-widest">
            Roll History
          </h2>
          <div className="space-y-1.5">
            {history.map((roll, i) => (
              <div key={i} className="flex items-center justify-between text-sm">
                <div className="flex items-center gap-2">
                  <span className="text-muted-foreground text-xs w-5 text-right">
                    #{i + 1}
                  </span>
                  <div className="flex gap-1">
                    {roll.values.map((v, j) => (
                      <span
                        key={j}
                        className={cn(
                          "inline-flex items-center justify-center w-7 h-7 rounded-md border text-xs font-bold",
                          v === 1
                            ? "border-emerald-500 bg-emerald-950/80 text-emerald-400"
                            : "border-amber-500/40 bg-amber-950/40 text-amber-400",
                        )}
                      >
                        {v === 1 ? "W" : v}
                      </span>
                    ))}
                  </div>
                  {roll.hasWild && (
                    <span className="text-emerald-400 text-xs">Wild!</span>
                  )}
                </div>
                <span className="font-mono font-semibold">+{roll.points}</span>
              </div>
            ))}
          </div>
          {finished && (
            <div className="border-t border-border pt-2 flex justify-between font-semibold text-sm">
              <span>Total</span>
              <span className="font-mono">{total}</span>
            </div>
          )}
        </div>
      )}

      {/* Rules (idle only) */}
      {idle && (
        <div className="rounded-xl border border-border/50 bg-card/50 p-4 space-y-3">
          <h2 className="text-[10px] font-semibold text-muted-foreground uppercase tracking-widest">
            How to Play
          </h2>
          <div className="text-sm text-muted-foreground space-y-1.5">
            <p>
              Select 3–6 dice and press{" "}
              <span className="text-foreground font-medium">Spin!</span>
            </p>
            <p>
              Any die showing{" "}
              <span className="text-emerald-400 font-medium">1 (Wild)</span>{" "}
              scores 11 pts and triggers another roll.
            </p>
            <p>No 1s? Your game ends. Aim for the highest score!</p>
          </div>
          <div className="grid grid-cols-3 gap-2 pt-1">
            {([1, 2, 3, 4, 5, 6] as const).map((v) => (
              <div
                key={v}
                className="flex items-center gap-2 text-xs text-muted-foreground"
              >
                <span
                  className={cn(
                    "inline-flex items-center justify-center w-7 h-7 rounded-md border font-bold",
                    v === 1
                      ? "border-emerald-500 bg-emerald-950/80 text-emerald-400"
                      : "border-amber-500/40 bg-amber-950/40 text-amber-400",
                  )}
                >
                  {v === 1 ? "W" : v}
                </span>
                <span>{v === 1 ? "11 pts" : `${v} pts`}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
