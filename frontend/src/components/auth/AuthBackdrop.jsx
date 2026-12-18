import { lazy } from "react";

import Scene3D from "../three/Scene3D";
import EmblemFallback from "./EmblemFallback";

const AuthScene3D = lazy(() => import("./AuthScene3D"));

// The stage behind the auth card. `mode` is what the form is doing.
function AuthBackdrop({ mode }) {
  return (
    <div aria-hidden="true" className="auth-backdrop">
      <Scene3D scene={AuthScene3D} mode={mode} fallback={<EmblemFallback mode={mode} />} />
    </div>
  );
}

export default AuthBackdrop;
