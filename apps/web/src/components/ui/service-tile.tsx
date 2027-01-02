/** Figma "Service tile": a shortcut on the home page with a drawn picture. */
export function ServiceTile({ label, image, onClick }: { label: string; image: string; onClick: () => void }) {
  return (
    <button data-slot="service-tile" type="button" onClick={onClick} className="flex w-full max-w-20 flex-col items-center gap-1 justify-self-center">
      <img src={image} alt="" className="size-14 object-cover" />
      <span className="type-caption-medium w-full text-center">{label}</span>
    </button>
  );
}
