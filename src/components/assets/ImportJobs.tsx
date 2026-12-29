import { X } from "lucide-react";
import { dismissJob } from "../../assets/library";
import { useAssets } from "../../store/useAssetStore";

/** Shows running imports, and problems until the user closes them. */
export default function ImportJobs() {
  const jobs = useAssets((state) => state.jobs);
  if (jobs.length === 0) return null;

  return (
    <ul className="import-jobs" aria-label="Imports" aria-live="polite">
      {jobs.map(({ id, name, stage, progress, error }) => (
        <li key={id} data-failed={error !== null || undefined}>
          <strong>{name}</strong>
          {error ? (
            <>
              <button
                type="button"
                className="row-button"
                aria-label={`Hide the problem with ${name}`}
                onClick={() => dismissJob(id)}
              >
                <X size={13} aria-hidden="true" />
              </button>
              <p>{error}</p>
            </>
          ) : (
            <>
              <span>{stage}</span>
              <progress value={progress} aria-label={`Import of ${name}`} />
            </>
          )}
        </li>
      ))}
    </ul>
  );
}
