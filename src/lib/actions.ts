import { preferences } from "./model";
import { z } from "zod";
import { saveJourney, enroll } from "./journeys";
import { launch, transition, simulate } from "./execution";
import { saveDraft, saveTemplate } from "./templates";
import { saveSegment } from "./segments";
import type { Store } from "./model";
import { preference } from "./customers";
export function apply(db: Store, type: string, input: unknown) {
  switch (type) {
    case "settings": {
      const s = preferences.parse(input);
      new Intl.DateTimeFormat("en", { timeZone: s.zone });
      if (
        !s.control ||
        s.control === 100 ||
        s.thresholds.some((list) =>
          list.some((v, i) => i > 0 && v <= list[i - 1]),
        )
      )
        throw Error("Review allocation or RFM thresholds");
      db.settings = s;
      return;
    }
    case "insight": {
      const { title, status } = z
        .object({
          title: z.string().regex(/^[a-zA-Z -]{1,80}$/),
          status: z.enum(["Saved", "Dismissed", "Investigated", "Open"]),
        })
        .parse(input);
      db.insights[title] = status;
      return;
    }
    case "dismissReminder": {
      const key = z.uuid().parse(input);
      db.reminders = db.reminders?.filter((r) => r.id !== key);
      return;
    }
    case "workflow":
      return saveJourney(db, input);
    case "enroll":
      enroll(db, input);
      return simulate(db, {});
    case "launch":
      return launch(db, input);
    case "transition":
      return transition(db, input);
    case "simulate":
      return simulate(db, input);
    case "draft":
      return saveDraft(db, input);
    case "template":
      return saveTemplate(db, input);
    case "segment":
      return saveSegment(db, input);
    case "customer":
      return preference(db, input);
    default:
      throw Error("Unknown operation");
  }
}
