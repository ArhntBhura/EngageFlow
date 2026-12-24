import { saveJourney, enroll } from "./journeys";
import { launch, transition, simulate } from "./execution";
import { saveDraft, saveTemplate } from "./templates";
import { saveSegment } from "./segments";
import type { Store } from "./model";
import { preference } from "./customers";
export function apply(db: Store, type: string, input: unknown) {
  switch (type) {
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
