"use client";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="card mx-auto mt-10 max-w-lg">
      <h1 className="text-2xl">Sidan gick inte att visa</h1>
      <p className="mt-2 mb-5 text-muted">Dina uppgifter är sparade. Försök igen, eller ladda om sidan om felet är kvar.</p>
      <Button onClick={reset}>Försök igen</Button>
    </div>
  );
}
