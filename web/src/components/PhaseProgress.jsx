// PhaseProgress — Phase 5. The three headline stat chips: phase, compliance, streak.
// Props: { enrollment } (EnrollmentState from GET /enrollments/me).
export function PhaseProgress({ enrollment }) {
  const { currentPhase, complianceRate, currentStreak } = enrollment;
  return (
    <div className="grid grid-cols-3 gap-3.5">
      <div className="ec-card rounded-[16px] px-[18px] py-4">
        <div className="text-[11px] font-medium uppercase tracking-[1px] text-ink/50">Phase</div>
        <div className="mt-0.5 text-[26px] font-bold">
          {currentPhase}
          <span className="text-[14px] text-ink/40"> / 9</span>
        </div>
      </div>

      <div className="ec-card rounded-[16px] px-[18px] py-4">
        <div className="text-[11px] font-medium uppercase tracking-[1px] text-ink/50">
          Compliance
        </div>
        <div className="mt-0.5 text-[26px] font-bold text-lime">
          {Math.round(complianceRate)}
          <span className="text-[14px] text-ink/40">%</span>
        </div>
      </div>

      <div className="rounded-[16px] border border-[rgba(255,140,80,.3)] bg-[linear-gradient(145deg,rgba(255,120,60,.16),rgba(255,120,60,.05))] px-[18px] py-4">
        <div className="text-[11px] font-medium uppercase tracking-[1px] text-danger-warm">
          Streak 🔥
        </div>
        <div className="mt-0.5 text-[26px] font-bold text-danger-warm">{currentStreak}</div>
      </div>
    </div>
  );
}

export default PhaseProgress;
