import { AnimatePresence } from "framer-motion";
import { Trash2 } from "lucide-react";

import { answerConfirm, useConfirmRequest } from "../../lib/confirm";
import Dialog from "../ui/Dialog";
import TactileButton from "../ui/TactileButton";

const cancel = () => answerConfirm(false);

// Shows whatever confirmAction() is asking. It looks like a deletion unless the
// request brings its own `icon`, `variant` and `cancel` label.
function ConfirmHost() {
  const request = useConfirmRequest();

  return (
    <AnimatePresence>
      {request && (
        <Dialog key={request.title} role="alertdialog" labelledBy="confirm-title" onClose={cancel} className="max-w-md">
          <div className="overflow-y-auto p-6 sm:p-7">
            <h2 id="confirm-title" className="break-words text-2xl font-bold">{request.title}</h2>
            <p className="mt-2 text-foreground-soft">{request.text}</p>

            <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <TactileButton variant="secondary" data-autofocus onClick={cancel}>
                {request.cancel || "Cancel"}
              </TactileButton>
              <TactileButton variant={request.variant || "danger"} icon={request.icon || Trash2} onClick={() => answerConfirm(true)}>
                {request.action}
              </TactileButton>
            </div>
          </div>
        </Dialog>
      )}
    </AnimatePresence>
  );
}

export default ConfirmHost;
