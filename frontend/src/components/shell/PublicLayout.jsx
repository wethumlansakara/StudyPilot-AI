import { Outlet } from "react-router-dom";

import PublicNavbar from "../PublicNavbar";

// Keeps the dock mounted between the public pages, so its pill can slide
// from one link to the next.
function PublicLayout() {
  return (
    <div className="min-h-dvh bg-page text-foreground">
      <PublicNavbar />
      {/* Room for the floating dock. Pages with a backdrop pull up under it. */}
      <div className="pt-21">
        <Outlet />
      </div>
    </div>
  );
}

export default PublicLayout;
