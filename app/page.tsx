import { LoadLensApp } from "@/components/LoadLensApp";

export default function Home() {
  return (
    <>
      <header className="site-header">
        <div className="container">
          <p className="brand">
            <span className="brand__mark" aria-hidden="true">
              ◆
            </span>{" "}
            LoadLens
          </p>
        </div>
      </header>
      <main id="main" className="container">
        <h1>Check a load before you book it</h1>
        <p className="lede">
          Paste a broker email or rate confirmation. LoadLens pulls out the lane, rate and miles, works out your
          rate-per-mile and flags anything you should confirm first.
        </p>
        <LoadLensApp />
      </main>
      <footer className="site-footer">
        <div className="container">
          <p>
            Built by Muhammad Subhan Zahid · FlyRank Frontend Internship capstone · AI by Google Gemini or Anthropic Claude. Don&apos;t paste
            anything you wouldn&apos;t send to a third-party service.
          </p>
        </div>
      </footer>
    </>
  );
}
