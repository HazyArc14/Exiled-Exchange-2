import type { FlipEvaluation, FlipItemSnapshot } from "../../../ipc/types";
import type { ServerEvents } from "../server";
import { findOptions, strongAffixes } from "./rules";

// eslint-disable-next-line @typescript-eslint/no-extraneous-class
export class FlipEvaluator {
  constructor(server: ServerEvents) {
    server.onEventAnyClient("CLIENT->MAIN::evaluate-flip", (e) => {
      // clients ignore responses to a `requestId` that isn't theirs
      server.sendEventTo("broadcast", {
        name: "MAIN->CLIENT::flip-evaluated",
        payload: {
          requestId: e.requestId,
          result: evaluate(e.itemSnapshot),
        },
      });
    });
  }
}

function evaluate(item: FlipItemSnapshot): FlipEvaluation {
  const options = findOptions(item);
  return {
    evaluated: options !== null,
    worth: Boolean(options?.length),
    options: options ?? [],
    keep: strongAffixes(item),
  };
}
