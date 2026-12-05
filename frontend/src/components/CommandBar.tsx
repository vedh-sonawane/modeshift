import { useStore } from '../store';

/**
 * STUB - top-centre command bar (⌘K / Ctrl+K). Implementers wire:
 *  - text input -> api.compilePolicy(text) (setCompiling true/false, setPolicy)
 *  - then api.simulate(policy) -> applySimResult(result, modes)
 *  - render the parsed Policy as a glass "policy card" (title, summary, lever chips)
 *  - a reset-to-baseline control.
 */
export default function CommandBar() {
  const policy = useStore((s) => s.policy);
  const compiling = useStore((s) => s.compiling);
  const simulating = useStore((s) => s.simulating);

  return (
    <div className="glass tick-frame w-[560px] px-4 py-3">
      <div className="hud-label mb-2">COMMAND · ⌘K</div>
      <div className="num text-sm text-secondary">
        {compiling
          ? 'Compiling policy…'
          : simulating
            ? 'Running simulation…'
            : policy
              ? policy.title
              : 'Type a policy in plain English… (stub)'}
      </div>
    </div>
  );
}
