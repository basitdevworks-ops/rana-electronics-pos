import { useEffect, useState } from "react";
import "./StartupSplash.css";

export default function StartupSplash({ children }) {
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setFinished(true);
    }, 2800);

    return () => window.clearTimeout(timer);
  }, []);

  if (finished) {
    return children;
  }

  return (
    <div className="rana-startup-splash" role="status" aria-label="Starting Rana Electronics POS">
      <img
        className="rana-startup-splash__art"
        src={`${import.meta.env.BASE_URL}branding/rana-electronics-splash.png`}
        alt="Rana Electronics POS"
      />

      <div className="rana-startup-splash__flow" aria-hidden="true">
        <span />
      </div>
    </div>
  );
}
