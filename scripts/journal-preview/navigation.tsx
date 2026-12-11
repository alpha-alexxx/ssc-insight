import type { AnchorHTMLAttributes, ReactNode } from "react";

// Keep workspace navigation inside this standalone review surface.
const noop = () => {};
export const useRouter = () => ({ push: noop, replace: noop, refresh: noop, prefetch: noop });
export const usePathname = () => "/journal";
export const useSearchParams = () => new URLSearchParams(location.search);
export const useParams = () => ({});
export default function Link({
  href,
  children,
  ...props
}: Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
  href: string | object;
  children?: ReactNode;
  prefetch?: boolean;
  replace?: boolean;
  scroll?: boolean;
}) {
  const { onClick, ...anchor } = props;
  delete anchor.prefetch;
  delete anchor.replace;
  delete anchor.scroll;
  return (
    <a
      {...anchor}
      href={typeof href === "string" ? href : "#"}
      onClick={(event) => {
        event.preventDefault();
        onClick?.(event);
      }}
    >
      {children}
    </a>
  );
}
