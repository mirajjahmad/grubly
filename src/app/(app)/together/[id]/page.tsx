import { Suspense } from "react";
import Together from "./view";

// The URL parameter is only known at request time, so read it inside a Suspense boundary.
async function WithParam({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Together id={id} />;
}

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<div className="grid min-h-[50vh] place-items-center text-5xl">🎰</div>}>
      <WithParam params={params} />
    </Suspense>
  );
}
