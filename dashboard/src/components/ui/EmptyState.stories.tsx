import type { Meta, StoryObj } from "@storybook/react";
import { Inbox, Search, AlertCircle, Palmtree } from "lucide-react";
import EmptyState from "./EmptyState";
import Button from "./Button";

const meta: Meta<typeof EmptyState> = {
  title: "Design System/EmptyState",
  component: EmptyState,
  tags: ["autodocs"],
  parameters: {
    layout: "centered",
    docs: {
      description: {
        component: "Placeholder shown when a list or table has no data. Includes icon, title, description, and optional action button.",
      },
    },
  },
  decorators: [
    (Story) => (
      <div className="w-[480px]">
        <Story />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof EmptyState>;

export const Default: Story = {
  args: {
    icon: Inbox,
    title: "No events yet",
    description: "Events will appear here once your agents start making requests.",
  },
};

export const WithAction: Story = {
  args: {
    icon: Search,
    title: "No results found",
    description: "Try adjusting your search or filter criteria to find what you're looking for.",
    action: <Button variant="secondary" size="default">Clear Filters</Button>,
  },
};

export const Error: Story = {
  args: {
    icon: AlertCircle,
    title: "Something went wrong",
    description: "We couldn't load your data. Please try again or contact support if the issue persists.",
    action: <Button variant="primary" size="default">Retry</Button>,
  },
};

export const Large: Story = {
  name: "Large (dashboard variant)",
  args: {
    size: "lg",
    icon: Palmtree,
    title: "Nothing here yet",
    description: "Activity will appear here once your agents start making requests.",
  },
};
