import Alert from "../ui/Alert";

// What useCardMarks() couldn't save
function MarkAlerts({ marks }) {
  return (
    <>
      {marks.error && <Alert className="mt-4">{marks.error}</Alert>}

      {marks.unsaved.length > 0 && (
        <Alert onRetry={marks.retry} className="mt-4">
          {navigator.onLine ? "Can't reach StudyPilot right now." : "You're offline."} Your answers are safe while this
          page is open, with {marks.unsaved.length} still to save.
        </Alert>
      )}
    </>
  );
}

export default MarkAlerts;
