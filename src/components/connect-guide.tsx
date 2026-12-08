import Link from "next/link";
import { baseUrl } from "@/lib/config";
import { getBrand } from "@/lib/settings";
import { CopyBlock } from "./copy-block";
import { StepGallery } from "./step-gallery";

// One MCP URL with browser sign-in (OAuth) everywhere; each app only differs in where you paste it.
export async function ConnectGuide() {
  const brand = await getBrand();
  const server = brand.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "videos";
  const url = `${baseUrl()}/api/mcp`;
  const others = [
    {
      name: "Claude Code",
      steps: ["Run this in your terminal, then type /mcp in Claude Code, pick the server and choose Authenticate."],
      code: `claude mcp add --transport http --scope user ${server} ${url}`,
    },
    {
      name: "Codex",
      steps: ["Run these two commands. The second opens your browser to sign in."],
      code: `codex mcp add ${server} --url ${url}\ncodex mcp login ${server}`,
    },
    {
      name: "Cursor",
      steps: ["Settings → Tools & MCP → New MCP server. Add this to mcp.json, save, then click Connect next to it."],
      code: JSON.stringify({ mcpServers: { [server]: { url } } }, null, 2),
    },
    {
      name: "Antigravity",
      steps: ["Agent panel → ⋯ → MCP Servers → Manage MCP Servers → View raw config. Add this, save, then sign in when asked."],
      code: JSON.stringify({ mcpServers: { [server]: { serverUrl: url } } }, null, 2),
    },
  ];

  return (
    <div className="space-y-1.5">
      <section className="panel border-white/10 !bg-[#262626] sm:p-8">
        <h3 className="panel-title">Your MCP server URL</h3>
        <div className="mt-4">
          <CopyBlock code={url} />
        </div>
        <h4 className="mt-8 font-medium">Claude (web or desktop app)</h4>
        <div className="mt-4">
          <StepGallery
            steps={[
              { img: "/connect/step-1.webp", alt: "Claude's message box with the + button", text: <>Open Claude and click <b className="font-medium text-paper">+</b> in the message box.</> },
              { img: "/connect/step-2.webp", alt: "Connectors menu with Manage connectors", text: <>Go to <b className="font-medium text-paper">Connectors → Manage connectors</b>.</> },
              { img: "/connect/step-3.webp", alt: "Connectors settings with Add custom connector", text: <>Click <b className="font-medium text-paper">Add → Add custom connector</b>.</> },
              { img: "/connect/step-4.webp", alt: "Add custom connector form", text: <>Name it {brand.name}, paste the URL above, click <b className="font-medium text-paper">Continue</b>.</> },
              { img: "/connect/step-5.webp", alt: `Allow Claude to use ${brand.name}`, text: <>Sign in to {brand.name} and click <b className="font-medium text-paper">Allow</b>. Done.</> },
            ]}
          />
        </div>
      </section>

      <div className="grid grid-cols-1 gap-1.5 md:grid-cols-2">
        {others.map((o) => (
          <section key={o.name} className="panel flex flex-col">
            <h3 className="panel-title">{o.name}</h3>
            <p className="mt-2 flex-1 text-sm text-muted">{o.steps[0]}</p>
            <div className="mt-4">
              <CopyBlock code={o.code} />
            </div>
          </section>
        ))}
      </div>

      <section className="panel">
        <h3 className="panel-title">Then just ask</h3>
        <div className="mt-4">
          <CopyBlock wrap code={`Use ${brand.name} to make a 15-second 9:16 teaser for my podcast "Late Signals". Dark, grainy, orange accents.`} />
        </div>
        <p className="mt-3 text-sm text-muted">
          The first time, your AI sets up your computer by itself. Pick a look from the <Link href="/styles" className="text-paper underline">style library</Link> or
          send it a reference video.
        </p>
      </section>
    </div>
  );
}
