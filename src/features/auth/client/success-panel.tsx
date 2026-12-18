import { OrbitLogo } from "@/features/auth/client/orbit-art";
import { StepHeading } from "@/features/auth/client/step-heading";

export function SuccessPanel({
  title,
  description,
  action,
}: {
  title: string;
  description: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="text-center" role="status">
      <OrbitLogo symbol />
      <StepHeading title={title}>{description}</StepHeading>
      {action}
    </div>
  );
}
