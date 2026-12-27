import type { Metadata } from "next";
import Link from "next/link";
import { Handi, MoodDish } from "@/components/art/food";
import { Genie } from "@/components/art/genie";
import { Bunting, Street } from "@/components/art/street";
import { Icon, type IconName } from "@/components/icon";
import { Logo } from "@/components/logo";
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from "@/lib/demo";

export const metadata: Metadata = {
  title: "How to use",
  description: "What Twiggy Genie is, how to order by chat or voice call, and how it keeps you safe.",
};

const README = "https://github.com/aaquiib/Twiggy-Genie#connect-an-mcp-client";
const LINK = "font-semibold underline underline-offset-4";

const STEPS = [
  {
    title: "Log in",
    text: "Use a demo account, or sign up with your own diet, allergies, budget and city.",
  },
  {
    title: "Say what you feel like",
    text: "Type it, or press Call and talk. English, Hindi and Hinglish all work.",
  },
  {
    title: "Check the bill and say yes",
    text: "Genie shows the dishes, the total and the delivery time first. Nothing is ordered before your yes.",
  },
  {
    title: "Follow your order",
    text: "Watch it move in the chat or under Orders. You can cancel until the kitchen starts to cook.",
  },
];

const TRY = [
  { say: "Something spicy under ₹300, in 30 minutes", see: "Genie keeps to your price and time." },
  { say: "Make it two", see: "Genie changes the cart and shows a new bill." },
  { say: "Swap it for something less spicy", see: "Genie finds another dish at the same restaurant." },
  { say: "Pav bhaji under 50", see: "If nothing fits, Genie offers a dearer one and asks you first." },
  { say: "Kuch meetha dikhao, 200 ke andar", see: "Genie answers in Hinglish." },
  { say: "My usual", see: "Genie looks at what you ordered before." },
];

const PROMISES: { icon: IconName; text: string }[] = [
  { icon: "blocked", text: "Dishes that list your allergen, or do not fit your diet, cannot be ordered." },
  { icon: "check", text: "No order without a bill and your plain yes. “Yes, but make it two” brings a new bill." },
  { icon: "receipt", text: "A dish above your price goes into the cart only after you agree." },
  { icon: "warning", text: "Above your usual budget, or above ₹2,000, Genie asks you a second time." },
];

export default function GuidePage() {
  return (
    <div className="min-h-dvh bg-cream">
      <header className="flex items-center justify-between gap-2 bg-turmeric px-3 py-1.5 sm:px-5">
        <Link href="/" aria-label="Twiggy Genie, go to the app">
          <Logo />
        </Link>
        <Link href="/" className="btn btn-primary">
          Open the app
        </Link>
      </header>

      <main>
        <Hero />
        <div className="mx-auto max-w-5xl space-y-14 px-4 py-12 sm:px-6">
          <section aria-labelledby="steps">
            <h2 id="steps" className="text-3xl">
              Order in four steps
            </h2>
            <ol className="mt-5 grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-4">
              {STEPS.map(({ title, text }, index) => (
                <li key={title} className="border-t-[3px] border-wood pt-3">
                  <span aria-hidden="true" className="font-display text-4xl font-extrabold text-stall">
                    {index + 1}
                  </span>
                  <h3 className="text-xl">{title}</h3>
                  <p className="mt-1 leading-snug">{text}</p>
                </li>
              ))}
            </ol>
          </section>

          <section aria-labelledby="demo">
            <h2 id="demo" className="text-3xl">
              Demo accounts
            </h2>
            <p className="mt-2 max-w-prose">
              The password for all three is{" "}
              <strong className="break-words select-all">{DEMO_PASSWORD}</strong>. Everyone shares
              them, so you may see someone else&apos;s chat or orders.{" "}
              <Link href="/signup" className={LINK}>
                Create your own account
              </Link>{" "}
              to start clean.
            </p>
            <ul className="mt-4 grid gap-3 md:grid-cols-3">
              {DEMO_ACCOUNTS.map(({ email, about }) => (
                <li key={email} className="rounded-xl bg-turmeric-soft px-4 py-3">
                  <strong className="block break-words select-all">{email}</strong>
                  {about}
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="try">
            <h2 id="try" className="text-3xl">
              Things to try
            </h2>
            <ul className="mt-4 grid gap-x-10 md:grid-cols-2">
              {TRY.map(({ say, see }) => (
                <li key={say} className="border-b border-line py-3">
                  <strong className="block font-display text-xl">“{say}”</strong>
                  <span className="text-ink-soft">{see}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <section
          aria-labelledby="promises"
          className="border-t-[12px] border-wood bg-stall text-white"
        >
          <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
            <h2 id="promises" className="text-3xl">
              Rules Genie cannot break
            </h2>
            <ul className="mt-5 grid gap-x-10 gap-y-4 md:grid-cols-2">
              {PROMISES.map(({ icon, text }) => (
                <li key={text} className="flex gap-3 text-lg leading-snug">
                  <Icon name={icon} className="mt-0.5 size-6 text-turmeric" />
                  {text}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <div className="mx-auto grid max-w-5xl gap-x-12 gap-y-10 px-4 py-12 sm:px-6 md:grid-cols-2">
          <section aria-labelledby="call">
            <h2 id="call" className="text-3xl">
              Talk to Genie
            </h2>
            <p className="mt-2">
              Press <strong>Call</strong> above the chat, allow the microphone, and pick English,
              Hindi or Hinglish. You can interrupt Genie at any time. After an order, the call ends
              by itself and the conversation stays in the chat.
            </p>
            <p className="mt-2">
              The small microphone button only types what you say into the text box.
            </p>
          </section>
          <section aria-labelledby="mcp">
            <h2 id="mcp" className="text-3xl">
              Use your own AI app
            </h2>
            <p className="mt-2">
              Twiggy is also an MCP server, so apps such as Claude Code can order through the same
              tools and food rules. This is its address:
              <strong className="mt-1 block break-words select-all">
                https://twiggy-genie-frsq.onrender.com/mcp
              </strong>
            </p>
            <p className="mt-2">
              <a href={README} className={LINK}>
                See how to get a token and connect
              </a>
            </p>
          </section>
          <section aria-labelledby="know" className="md:col-span-2">
            <h2 id="know" className="text-3xl">
              Good to know
            </h2>
            <p className="mt-2 max-w-prose">
              This is a demo. No real food is sent and nothing is paid. Orders are sped up, so one is
              delivered in about five and a half minutes. Restaurants are in Bengaluru, Mumbai,
              Delhi, Hyderabad, Chennai and Pune. Genie trusts the allergens on the menu, so please
              do not rely on it for a real allergy.
            </p>
            <Link href="/" className="btn btn-order mt-6 px-8">
              Start ordering
            </Link>
          </section>
        </div>
      </main>
    </div>
  );
}

/** Genie at the food stall, saying what the app does. */
function Hero() {
  return (
    <div className="relative h-88 overflow-hidden border-b-[12px] border-wood bg-turmeric [container-type:size] sm:h-104">
      <Street className="absolute inset-0 size-full" />
      <Bunting className="absolute -top-2 left-1/2 w-full min-w-[640px] -translate-x-1/2" />
      <div className="absolute inset-0 [--genie:min(34cqw,58cqh)]">
        <div className="absolute right-[5%] bottom-[7cqh] w-(--genie) sm:right-[12%]">
          <Genie ladle mood="happy" look={-5} className="w-full" />
        </div>
        <Handi className="absolute right-[calc(5%+var(--genie)*0.15)] -bottom-1 w-[calc(var(--genie)*0.7)] sm:right-[calc(12%+var(--genie)*0.15)]" />
        <div className="absolute bottom-[3cqh] left-[6%] flex gap-[4cqw] max-sm:hidden *:w-[min(16cqw,46cqh)]">
          <span>
            <MoodDish mood="chatpata" />
          </span>
          <span>
            <MoodDish mood="rain" />
          </span>
          <span>
            <MoodDish mood="happy" />
          </span>
        </div>
        <div className="absolute top-[13cqh] left-4 w-[60%] rounded-[20px] rounded-br-sm border-[3px] border-ink bg-white px-4 py-3 sm:left-[6%] sm:w-[54%] sm:px-6 sm:py-4">
          <h1 className="text-2xl font-extrabold [font-stretch:90%] sm:text-4xl">
            Tell Genie your mood, get your food
          </h1>
          <p className="mt-1.5 text-sm leading-snug sm:text-lg">
            Twiggy Genie orders food by chat or voice call, and follows your diet, allergies and
            budget.
          </p>
        </div>
      </div>
    </div>
  );
}
