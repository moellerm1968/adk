export const INTENTS = [
    {
        type: "create_sprint",
        label: "Create Sprint",
        roles: ["sm"],
        samplePayload: {
            sprintId: "1",
            title: "Sprint 1",
            startDate: "2026-04-02",
            endDate: "2026-04-16"
        }
    },
    { type: "open_planning", label: "Open Planning", roles: ["sm"], samplePayload: {} },
    {
        type: "set_sprint_goal",
        label: "Set Sprint Goal",
        roles: ["po"],
        samplePayload: { goal: "Deliver ScrumFlow MVP" }
    },
    {
        type: "commit_stories",
        label: "Commit Stories",
        roles: ["po"],
        samplePayload: { storyIds: ["story-1"] }
    },
    {
        type: "set_team_capacity",
        label: "Set Team Capacity",
        roles: ["sm"],
        samplePayload: { capacity: 28 }
    },
    {
        type: "confirm_breakdown",
        label: "Confirm Breakdown",
        roles: ["lead-dev"],
        samplePayload: { notes: "Tasks reviewed and accepted." }
    },
    { type: "close_planning", label: "Close Planning", roles: ["sm"], samplePayload: {} },
    {
        type: "open_daily",
        label: "Open Daily",
        roles: ["sm"],
        samplePayload: { date: "2026-04-03" }
    },
    {
        type: "submit_update",
        label: "Submit Daily Update",
        roles: ["po", "sm", "lead-dev", "dev", "devops", "tester"],
        samplePayload: { summary: "Yesterday: setup complete. Today: implement workflow. Blockers: none." }
    },
    {
        type: "report_blocker",
        label: "Report Blocker",
        roles: ["po", "sm", "lead-dev", "dev", "devops", "tester"],
        samplePayload: { blocker: "Need PO decision on priority." }
    },
    {
        type: "review_blockers",
        label: "Review Blockers",
        roles: ["sm"],
        samplePayload: { notes: "Blockers triaged." }
    },
    { type: "close_daily", label: "Close Daily", roles: ["sm"], samplePayload: {} },
    { type: "open_review", label: "Open Review", roles: ["sm"], samplePayload: {} },
    {
        type: "mark_demos_complete",
        label: "Mark Demos Complete",
        roles: ["lead-dev"],
        samplePayload: { notes: "All planned demos shown." }
    },
    {
        type: "record_feedback",
        label: "Record Feedback",
        roles: ["po"],
        samplePayload: { feedback: "Stakeholders approved the MVP direction." }
    },
    {
        type: "record_velocity",
        label: "Record Velocity",
        roles: ["sm"],
        samplePayload: { velocity: 21 }
    },
    {
        type: "accept_increment",
        label: "Accept Increment",
        roles: ["po"],
        samplePayload: { notes: "Increment accepted." }
    },
    { type: "open_retro", label: "Open Retro", roles: ["sm"], samplePayload: {} },
    {
        type: "submit_retro_item",
        label: "Submit Retro Item",
        roles: ["po", "sm", "lead-dev", "dev", "devops", "tester"],
        samplePayload: { category: "keep", text: "Daily notes were easy to follow." }
    },
    {
        type: "vote_on_items",
        label: "Vote On Retro Item",
        roles: ["po", "sm", "lead-dev", "dev", "devops", "tester"],
        samplePayload: { itemId: "retro-item-1", votes: 2 }
    },
    {
        type: "define_actions",
        label: "Define Retro Actions",
        roles: ["sm"],
        samplePayload: { actions: ["Automate backlog snapshot after planning."] }
    },
    { type: "close_retro", label: "Close Retro", roles: ["sm"], samplePayload: {} },
    { type: "open_refinement", label: "Open Refinement", roles: ["sm"], samplePayload: {} },
    {
        type: "present_stories",
        label: "Present Stories",
        roles: ["po"],
        samplePayload: { storyIds: ["story-1", "story-2"] }
    },
    {
        type: "submit_estimates",
        label: "Submit Estimates",
        roles: ["lead-dev", "dev", "devops", "tester"],
        samplePayload: {
            estimates: [
                { storyId: "story-1", points: 3 },
                { storyId: "story-2", points: 5 }
            ]
        }
    },
    {
        type: "accept_refined_stories",
        label: "Accept Refined Stories",
        roles: ["po"],
        samplePayload: { storyIds: ["story-1"] }
    },
    { type: "close_refinement", label: "Close Refinement", roles: ["sm"], samplePayload: {} },
    {
        type: "create_story",
        label: "Create Story",
        roles: ["po", "lead-dev"],
        samplePayload: {
            storyId: "story-1",
            title: "Create event store",
            description: "Implement append-only event log.",
            priority: 1
        }
    },
    {
        type: "update_story",
        label: "Update Story",
        roles: ["po", "lead-dev"],
        samplePayload: { storyId: "story-1", status: "refined" }
    },
    {
        type: "assign_story_to_sprint",
        label: "Assign Story To Sprint",
        roles: ["po"],
        samplePayload: { storyId: "story-1", sprintId: "1" }
    }
];
