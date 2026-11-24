// Guided course (ROADMAP 3.2): 5–7 corners in lap order. Server-rendered list; it hydrates only to
// tick the stops done. Each stop says what the relief does there
// and either sends the reader to the challenge (the exercise) or shows the spot on the profile. Done
// stops are read from the challenge's own scoreboard, so nothing new is stored.
import { i18n } from '../i18n/index.ts';
import type { Locale } from '../i18n/locales.ts';
import { useStoredJson } from './browser-state.ts';
import { isChallengeScores, zoneDone, type ChallengeScores } from './lab-types.ts';

export interface CourseStepView {
  /** Challenge zone key (`Z3`) when the stop has an exercise; null = a stop to look at. */
  readonly zoneKey: string | null;
  readonly label: string;
  readonly reading: string;
  readonly startM: number;
}

interface Props {
  readonly locale: Locale;
  readonly steps: readonly CourseStepView[];
  readonly storageKey: string;
}

const NO_SCORES: ChallengeScores = {};

export default function GuidedCourse({ locale, steps, storageKey }: Props) {
  const { t } = i18n(locale);
  const copy = t.lab.course;
  const [scores] = useStoredJson<ChallengeScores>(storageKey, NO_SCORES, isChallengeScores);
  const exercises = steps.filter((step) => step.zoneKey !== null);
  const done = exercises.filter((step) => step.zoneKey !== null && zoneDone(scores, step.zoneKey)).length;

  return (
    <div>
      {exercises.length > 0 && <p className="mb-3 text-sm text-fog" role="status" data-course-progress>{copy.progress(done, exercises.length)}</p>}
      <ol className="space-y-3">
        {steps.map((step, index) => {
          const finished = step.zoneKey !== null && zoneDone(scores, step.zoneKey);
          return (
            <li key={step.startM} className="grid grid-cols-[2rem_minmax(0,1fr)] gap-3 rounded-lg border border-line p-3" data-done={finished}>
              <span className={`heading grid h-8 w-8 place-items-center rounded-full text-sm ${finished ? 'bg-good text-asphalt' : 'bg-raised'}`} aria-hidden="true">{finished ? '✓' : index + 1}</span>
              <div>
                <p className="font-semibold">{copy.stop(index + 1)} · {step.label}{finished && <span className="sr-only"> ({copy.done})</span>}</p>
                <p className="mt-1 text-sm">{step.reading}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {/* data-challenge / data-cursor: the page's own handler moves the challenge or the cursor, scrolls and moves focus (same as the zones table). */}
                  {step.zoneKey !== null && <button type="button" className="btn" data-challenge={step.zoneKey} aria-label={`${finished ? copy.again : copy.exercise}: ${step.label}`}>{finished ? copy.again : copy.exercise}</button>}
                  <button type="button" className="btn" data-cursor={step.startM} aria-label={`${copy.look}: ${step.label}`}>{copy.look}</button>
                </div>
                {step.zoneKey === null && <p className="mt-1 text-xs text-fog">{copy.lookOnly}</p>}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
