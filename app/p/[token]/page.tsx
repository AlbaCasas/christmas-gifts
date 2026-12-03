import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Journey } from "@/components/Journey";
import { loadJourney } from "@/lib/view";

// Each visit reads the current state of the letter and the draw.
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ token: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const data = await loadJourney((await params).token);
  return { title: data ? `La carta de ${data.name}` : "Amigo invisible de Reyes" };
}

export default async function PersonPage({ params }: Props) {
  const data = await loadJourney((await params).token);
  if (!data) notFound();
  return <Journey data={data} />;
}
