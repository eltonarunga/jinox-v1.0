type PrototypeDataNoticeProps = { className?: string };

export function PrototypeDataNotice({ className = "" }: PrototypeDataNoticeProps) {
  return (
    <aside
      role="note"
      aria-label="Prototype data-use restriction"
      className={`rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-950 ${className}`}
    >
      <p>
        <strong>Prototype data restriction.</strong> Use synthetic data only. Do not upload real patient information, identifiable clinical records, radiographs, scans, genomic data, or other sensitive health information.
      </p>
      <p className="mt-1 text-xs leading-5 text-amber-900">
        File inspection, malware scanning, and robust de-identification are not complete. Consent or an ethics waiver does not make this prototype safe for real patient data. Browser-side file checks are not a security boundary.
      </p>
    </aside>
  );
}
