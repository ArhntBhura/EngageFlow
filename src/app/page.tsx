import Home from "@/components/home";
import { seed } from "@/lib/seed";
import { profiles } from "@/lib/customers";
import { channels, draft, money } from "@/lib/model";
import { render, suggestions } from "@/lib/templates";
import { audience } from "@/lib/segments";
export default function Page() {
  const db = seed(),
    people = profiles(db);
  const samples = channels.map((channel) => {
    const d = { ...draft(db.settings, db.workspace), channel, discount: 10 };
    const { matching, eligible, cost } = audience(
      db,
      people,
      { field: "Cart value", op: "Greater than", value: "3000" },
      channel,
      d,
    );
    const { a, b } = suggestions(d, "Friendly", "English");
    return {
      channel,
      eligible: eligible.length,
      excluded: matching.length - eligible.length,
      cost: money(cost),
      a: render(a, eligible[0], db, d),
      b: render(b, eligible[0], db, d),
    };
  });
  return <Home samples={samples} />;
}
