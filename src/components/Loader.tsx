import { Brand } from "./ui/brand";
export default function Loader() {
  return (
    <div className="blueprint min-h-dvh grid place-items-center" role="status">
      <Brand />
      <span className="sr-only">Loading Oath</span>
    </div>
  );
}
