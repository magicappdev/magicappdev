import { Mail, MessageCircle } from "lucide-react";

import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { GitHubIcon } from "@/components/ui/GitHubIcon";
import { Typography } from "@/components/ui/Typography";

const CONTACT_EMAIL = "dev.magicapp@gmail.com";
const GITHUB_ISSUES_URL =
  "https://github.com/magicappdev/magicappdev/issues/new";
const DISCORD_URL = "https://discord.gg/PpmKS8ZTPt";

function openExternal(url: string) {
  window.open(url, "_blank", "noopener,noreferrer");
}

/**
 * Contact page.
 *
 * The former contact form only logged submissions on the server and
 * pretended they were delivered — no message ever reached a human, so it
 * was removed (the API now answers `POST /contact` with 410). This page
 * links to the real channels instead: e-mail, GitHub Issues, and Discord.
 */
export default function ContactPage() {
  return (
    <div className="max-w-5xl py-12 mx-auto space-y-12">
      <div className="space-y-4 text-center">
        <Typography variant="display" className="text-primary">
          Get in Touch
        </Typography>
        <Typography variant="body" className="text-xl opacity-70">
          Have a question or feedback? Reach us directly — we removed our old
          contact form because it did not reliably deliver messages.
        </Typography>
      </div>
      <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
        <Card className="p-6 space-y-4 border-outline/5">
          <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-primary/10 text-primary">
            <Mail size={20} />
          </div>
          <div className="space-y-2">
            <Typography variant="title" className="text-sm">
              Email Us
            </Typography>
            <Typography variant="body" className="text-sm opacity-60">
              {CONTACT_EMAIL}
            </Typography>
            <Button
              variant="outlined"
              size="sm"
              className="w-full rounded-full"
              onClick={() => openExternal(`mailto:${CONTACT_EMAIL}`)}
            >
              Write an E-Mail
            </Button>
          </div>
        </Card>

        <Card className="p-6 space-y-4 border-outline/5">
          <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-secondary-container/50 text-primary">
            <GitHubIcon className="w-5 h-5" />
          </div>
          <div className="space-y-2">
            <Typography variant="title" className="text-sm">
              GitHub Issues
            </Typography>
            <Typography variant="body" className="text-sm opacity-60">
              Bug reports and feature requests
            </Typography>
            <Button
              variant="outlined"
              size="sm"
              className="w-full rounded-full"
              onClick={() => openExternal(GITHUB_ISSUES_URL)}
            >
              Open an Issue
            </Button>
          </div>
        </Card>

        <Card className="p-6 space-y-4 border-outline/5">
          <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-tertiary/10 text-tertiary">
            <MessageCircle size={20} />
          </div>
          <div className="space-y-2">
            <Typography variant="title" className="text-sm">
              Discord Community
            </Typography>
            <Typography variant="body" className="text-sm opacity-60">
              Chat with the community
            </Typography>
            <Button
              variant="outlined"
              size="sm"
              className="w-full rounded-full"
              onClick={() => openExternal(DISCORD_URL)}
            >
              Join Server
            </Button>
          </div>
        </Card>
      </div>
    </div>
  );
}
