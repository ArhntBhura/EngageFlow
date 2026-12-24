import { saveSegment } from "./segments";
import type { Store } from "./model";
import { preference } from "./customers";
export function apply(db: Store, type: string, input: unknown) {
  switch (type) {
    case "segment":
      return saveSegment(db, input);
    case "customer":
      return preference(db, input);
    default:
      throw Error("Unknown operation");
  }
}
