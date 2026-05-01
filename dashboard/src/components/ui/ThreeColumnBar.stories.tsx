import type { Meta, StoryObj } from "@storybook/react";
import ThreeColumnBar from "./ThreeColumnBar";

const meta: Meta<typeof ThreeColumnBar> = {
  title: "Design System/ThreeColumnBar",
  component: ThreeColumnBar,
  tags: ["autodocs"],
  parameters: {
    layout: "padded",
    docs: {
      description: {
        component: "A three-column layout bar used on the onboarding welcome screen to highlight key features.",
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof ThreeColumnBar>;

const sampleContent = (heading: string) => (
  <>
    <div className="w-8 h-8 rounded-lg bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center text-neutral-500 dark:text-neutral-400">
      <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5}>
        <rect x="3" y="3" width="18" height="18" rx="2" />
        <path d="M3 9h18" />
      </svg>
    </div>
    <h3 className="mt-6 text-[15px] font-normal text-neutral-900 dark:text-neutral-100">
      {heading}
    </h3>
    <p className="mt-4 text-[13px] font-normal text-neutral-700 dark:text-neutral-400 leading-[1.55]">
      Description for {heading.toLowerCase()}.
    </p>
  </>
);

export const Default: Story = {
  args: {
    columns: [
      { content: sampleContent("Policy Enforcement") },
      { content: sampleContent("Conversational Consent") },
      { content: sampleContent("Visual Dashboard") },
    ],
  },
};