"use client";
import { useId, useState } from "react";
import styles from "./fibre-journey.module.css";

type Point = { date: string; score: number };
export function ScoreTrend({
  points,
  target,
  compact = false,
}: {
  points: Point[];
  target: number;
  compact?: boolean;
}) {
  const id = useId();
  const [selected, setSelected] = useState(points.length - 1);
  const floor = Math.min(...points.map((p) => p.score)) - 25;
  const ceiling = Math.max(target, ...points.map((p) => p.score)) + 12;
  const y = (value: number) => (100 * (ceiling - value)) / (ceiling - floor);
  const coords = points.map((p, i) => ({ x: (i * 500) / (points.length - 1), y: y(p.score) }));
  const path = coords
    .map(({ x, y }, i) =>
      i
        ? "C" + (x - 50) + " " + coords[i - 1].y + " " + (x - 50) + " " + y + " " + x + " " + y
        : "M0 " + y,
    )
    .join(" ");
  return (
    <div className={styles.trend}>
      <div className={styles.chartHeader}>
        <strong>
          {compact
            ? "Score trend"
            : points[selected].date + " · " + points[selected].score + " marks"}
        </strong>
        <span>Target {target}</span>
      </div>
      <div className={styles.plot}>
        <svg
          viewBox="0 0 500 100"
          preserveAspectRatio="none"
          role="img"
          aria-label={points.map((p) => p.date + ", " + p.score + " marks").join(". ")}
        >
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop stopColor="currentColor" stopOpacity=".24" />
              <stop offset="1" stopColor="currentColor" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[35, 65, 96].map((row) => (
            <path
              key={row}
              d={"M0 " + row + "h500"}
              stroke="var(--border)"
              vectorEffect="non-scaling-stroke"
            />
          ))}
          <path
            d={"M0 " + y(target) + "h500"}
            stroke="var(--muted-foreground)"
            strokeDasharray="5 5"
            vectorEffect="non-scaling-stroke"
          />
          <path d={path + " L500 100H0Z"} fill={"url(#" + id + ")"} />
          {!compact &&
            [-3, -2, -1, 1, 2, 3].map((i) => (
              <path
                key={i}
                className={styles.thread}
                style={{ transform: "translateY(calc(" + i * 10 + "px * (1 - var(--reveal,1))))" }}
                d={path}
                stroke="currentColor"
                fill="none"
                opacity=".25"
              />
            ))}
          <path
            d={path}
            stroke="currentColor"
            vectorEffect="non-scaling-stroke"
            strokeWidth="3"
            fill="none"
          />
        </svg>
        {coords.map(({ x, y }, i) => {
          const position = { left: x / 5 + "%", top: y + "%" };
          return compact ? (
            <i key={i} style={position} />
          ) : (
            <button
              key={i}
              type="button"
              aria-pressed={selected === i}
              onFocus={() => setSelected(i)}
              onMouseEnter={() => setSelected(i)}
              onClick={() => setSelected(i)}
              style={position}
              aria-label={points[i].date + ", " + points[i].score + " marks"}
            />
          );
        })}
      </div>
      <div className={styles.dates}>
        {points.map(({ date }, i) => (
          <span key={date} style={{ left: coords[i].x / 5 + "%" }}>
            {date}
          </span>
        ))}
      </div>
    </div>
  );
}
export function Session({ tasks, title }: { tasks: string[]; title: string }) {
  const [done, setDone] = useState<string[]>([]);
  return (
    <div className={styles.session}>
      <div className={styles.chartHeader}>
        <strong>{title}</strong>
        <span aria-live="polite">
          {done.length} / {tasks.length}
        </span>
      </div>
      <progress aria-label="Study session progress" value={done.length} max={tasks.length} />
      {tasks.map((task) => (
        <label key={task}>
          <input
            type="checkbox"
            checked={done.includes(task)}
            onChange={(e) =>
              setDone(e.target.checked ? [...done, task] : done.filter((t) => t !== task))
            }
          />
          <span>{task}</span>
        </label>
      ))}
    </div>
  );
}
