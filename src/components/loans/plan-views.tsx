"use client";
import { useState } from "react";
import type { PlanMonth } from "@/lib/loan";
import type { Period } from "@/lib/period";
import { Segmented } from "../ui/form";
import { PlanTable } from "./plan-table";

/** Uppställningen för alla lån ihop, eller bara den ena sorten. */
export function PlanViews({ views, now }: { views: { id: string; name: string; months: PlanMonth[] }[]; now: Period }) {
  const [id, setId] = useState(views[0].id);
  const view = views.find((v) => v.id === id) ?? views[0];
  return (
    <>
      {views.length > 1 && <div className="mb-3 max-w-md"><Segmented legend="Visa" value={view.id} onChange={setId} options={views.map((v) => ({ value: v.id, label: v.name }))} /></div>}
      <PlanTable key={view.id} months={view.months} now={now} />
    </>
  );
}
