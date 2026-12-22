import { PageSkeleton } from "@/components/Skeleton";

export default function Loading() {
  return <><div className="only-d"><PageSkeleton kind="form" title="Paramètres" /></div><div className="only-m"><PageSkeleton kind="form" title="Profil" /></div></>;
}
