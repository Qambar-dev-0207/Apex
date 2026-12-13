import { Doodle } from "./DoodleSprite";

export type ApexFaceExpression =
  | "idle"
  | "thinking"
  | "verifying"
  | "failed"
  | "restored";

const EXPRESSION_LABELS: Record<ApexFaceExpression, string> = {
  idle: "APEX face: idle",
  thinking: "APEX face: planning",
  verifying: "APEX face: verifying",
  failed: "APEX face: check failed",
  restored: "APEX face: restored cleanly",
};

export default function ApexFace({
  expression,
  className = "w-12 h-12",
  decorative = false,
}: {
  expression: ApexFaceExpression;
  className?: string;
  decorative?: boolean;
}) {
  return (
    <svg
      viewBox="0 0 64 64"
      className={`shrink-0 block ${className}`}
      role={decorative ? undefined : "img"}
      aria-label={decorative ? undefined : EXPRESSION_LABELS[expression]}
      aria-hidden={decorative ? "true" : undefined}
    >
      <DoodleSymbol id={`face-${expression}`} />
    </svg>
  );
}

function DoodleSymbol({ id }: { id: string }) {
  return <use href={`#${id}`} />;
}
export { Doodle };
