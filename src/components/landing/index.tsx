import { LandingError } from "./landing-error";
import { GravityHome } from "./orbit/home";
import { LANDING_PLAN } from "./plan-data";

export function Landing({ errorCode }: { errorCode?: string }) {
  return (
    <>
      <LandingError errorCode={errorCode} />
      <GravityHome plan={LANDING_PLAN} />
    </>
  );
}
