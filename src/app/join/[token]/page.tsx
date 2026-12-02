import { Suspense } from "react";
import Join from "./view";

// The URL parameter is only known at request time, so read it inside a Suspense boundary.
async function WithParam({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <Join token={token} />;
}

export default function Page({ params }: { params: Promise<{ token: string }> }) {
  return (
    <Suspense fallback={<div className="grid min-h-dvh place-items-center text-5xl">💌</div>}>
      <WithParam params={params} />
    </Suspense>
  );
}
