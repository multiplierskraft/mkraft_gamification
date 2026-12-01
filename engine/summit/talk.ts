/**
 * Tent talk: a one-to-one conversation with a climber. The character's reply, how the leader's
 * words land (psychological tags), and the coach's read all come from Claude on the server
 * (server/summit/talk.ts); this file holds what both sides share: the shapes, the prompt, and
 * the offline replies used when no AI is available. Pure: no React, no browser, no network.
 * (From the original app's src/lib/meeting-agent-server.ts.)
 */

export type AgentPsychologicalTag = {
  label: string;
  category: "empathy" | "safety" | "constructive" | "warning" | "bias" | "tone";
  scoreEffect?: string; // e.g. "+12 Trust", "-15 Stress"
  description: string;
};

export type AgentAnalysisInput = {
  memberId: string;
  memberName: string;
  memberRole: string;
  memberMood: string;
  stressLevel: number;
  relationship: number;
  needs: string;
  stressors: string;
  communicationStyle: string;
  theme: string;
  userMessage: string;
  conversationHistory: Array<{ from: "you" | "them"; text: string }>;
  /** Which simulation world the character lives in, so replies stay in-world. */
  worldContext?: string;
  /** Offline replies keyed by detected intent, used when no AI key is configured. */
  fallbackLines?: { probe: string; warm: string; blame: string; neutral: string };
};

export type AgentAnalysisResult = {
  characterReply: string;
  psychologicalTags: AgentPsychologicalTag[];
  perceivedTone: string;
  subtextAnalysis: string;
  updatedMood: string;
  updatedBodyLanguage: string;
  updatedEyeContact: string;
  stressDelta: number; // e.g. -10 or +12
  trustDelta: number; // e.g. +5 or -4
  aiCoachTip: string;

  // AI Leadership Coach Analysis (Right Panel)
  currentRead?: string;
  conversationStage?: string;
  nextMoveAdvice?: string;
  expectedImpact?: string;
  didWell?: string[];
  watchOut?: string;
  skills?: {
    listening: number;
    empathy: number;
    coaching: number;
    clarity: number;
  };
};

export type SuggestedApproach = {
  id: string;
  title: string;
  detail: string;
  tag: string;
  recommended: boolean;
  recognition: string;
};


const TAG_CATEGORIES: AgentPsychologicalTag["category"][] = [
  "empathy",
  "safety",
  "constructive",
  "warning",
  "bias",
  "tone",
];

/** Tags with a category the game knows (anything else reads as constructive). */
export const normaliseTags = (tags: AgentPsychologicalTag[] | undefined): AgentPsychologicalTag[] =>
  (tags ?? []).map((t) => ({
    ...t,
    category: TAG_CATEGORIES.includes(t.category) ? t.category : "constructive",
  }));

/** The instructions for one turn of a tent talk. */
export function talkPrompt(input: AgentAnalysisInput): string {
  return `
You are an AI Leadership Simulation Engine and Character Roleplay Agent for a high-stakes executive simulation.
${
  input.worldContext
    ? `
SIMULATION WORLD (stay strictly inside it): ${input.worldContext}
`
    : ""
}
Character Profile:
- Name: ${input.memberName}
- Role: ${input.memberRole}
- Current Mood: ${input.memberMood}
- Stress Level: ${input.stressLevel}%
- Relationship Trust: ${input.relationship}%
- Psychological Needs: ${input.needs}
- Primary Stressors: ${input.stressors}
- Communication Style: ${input.communicationStyle}
- Current Scenario Theme: ${input.theme}

Recent Conversation History:
${
  input.conversationHistory.length === 0
    ? "(This is the first turn of the meeting)"
    : input.conversationHistory
        .map((h) => `${h.from === "you" ? "Candidate (Leader)" : input.memberName}: "${h.text}"`)
        .join("\n")
}

Candidate's Latest Message:
"${input.userMessage}"

CRITICAL ROLEPLAY CONTINUITY INSTRUCTIONS:
1. READ THE RECENT CONVERSATION HISTORY VERY CAREFULLY.
2. DO NOT repeat any sentence, explanation, phrase, or greeting already present in the conversation history!
3. Continue the conversation organically and naturally, directly addressing the candidate's latest message: "${input.userMessage}".
4. Advance the narrative to the next logical step (e.g., specific technical details of what broke, trade-offs on scope, concrete timeline commitments, or feelings about the current situation).
5. Keep ${input.memberName}'s response authentic, grounded in their role as ${input.memberRole}, concise (20 to 50 words), and aligned with theme "${input.theme}".

Tasks:
1. JUDGE THE CANDIDATE'S MESSAGE PSYCHOLOGICALLY:
   - Identify 2 to 4 psychological tags/badges describing what the candidate's input demonstrates (e.g., Psychological Safety, Active Inquiry, Root Cause Focus, Autonomy Granting, Scope De-escalation OR Warning: Micromanagement, Blame Shifting, Urgency Bias, Dismissive Tone).
   - Category must be one of: "empathy" | "safety" | "constructive" | "warning" | "bias" | "tone".
   - Provide scoreEffect as descriptive word hints (e.g., "Builds Trust", "Eases Pressure", "Elevates Pressure", "Neutral Impact"). Do NOT use numeric math expressions or numbers.
   - Provide a concise description explaining the psychological impact on ${input.memberName}.
   - Provide the perceived tone and subtext analysis of what the candidate's words imply.

2. GENERATE CHARACTER RESPONSE:
   - Roleplay as ${input.memberName} replying directly and organically to the candidate's latest message.

3. UPDATE PSYCHOLOGICAL STATE & COACHING TIP:
   - Output updatedMood (e.g., "Relieved & Receptive", "Focused", "Anxious", "Valued", "Guarded").
   - Output updatedBodyLanguage (e.g., "Uncrossing arms, leaning forward with a nod").
   - Output updatedEyeContact (e.g., "Direct, warm eye contact", "Attentive & engaged").
   - Calculate stressDelta (integer between -20 and +20).
   - Calculate trustDelta (integer between -15 and +15).
   - Output aiCoachTip giving brief actionable executive coaching advice for the candidate.
   - Output currentRead summarizing how the member feels and whether they are open to problem solving.
   - Output conversationStage (e.g., "Emotion → Problem Solving" or "Triage → Strategy").
   - Output nextMoveAdvice (e.g., "Explore process gaps. Avoid discussing accountability yet.").
   - Output expectedImpact as descriptive word hints (e.g., "Builds High Trust · Reduces Stress", "Encourages Openness", "Protects Psychological Safety"). Do NOT include numeric scores or numbers.
   - Output didWell array with 2-3 short bullet points of positive leadership behaviors.
   - Output watchOut warning sentence highlighting potential pitfalls if the leader rushes.
   - Output skills object with integer percentages (0-100) for listening, empathy, coaching, clarity.
`;
}

/** What a turn's answer must look like (JSON schema for structured output). */
export const TALK_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    characterReply: { type: "string" },
    perceivedTone: { type: "string" },
    subtextAnalysis: { type: "string" },
    updatedMood: { type: "string" },
    updatedBodyLanguage: { type: "string" },
    updatedEyeContact: { type: "string" },
    stressDelta: { type: "integer" },
    trustDelta: { type: "integer" },
    aiCoachTip: { type: "string" },
    currentRead: { type: "string" },
    conversationStage: { type: "string" },
    nextMoveAdvice: { type: "string" },
    expectedImpact: { type: "string" },
    didWell: { type: "array", items: { type: "string" } },
    watchOut: { type: "string" },
    skills: {
      type: "object",
      additionalProperties: false,
      properties: {
        listening: { type: "integer" },
        empathy: { type: "integer" },
        coaching: { type: "integer" },
        clarity: { type: "integer" },
      },
      required: ["listening", "empathy", "coaching", "clarity"],
    },
    psychologicalTags: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          label: { type: "string" },
          category: { type: "string", enum: TAG_CATEGORIES },
          scoreEffect: { type: "string" },
          description: { type: "string" },
        },
        required: ["label", "category", "scoreEffect", "description"],
      },
    },
  },
  required: [
    "characterReply",
    "perceivedTone",
    "subtextAnalysis",
    "updatedMood",
    "updatedBodyLanguage",
    "updatedEyeContact",
    "stressDelta",
    "trustDelta",
    "aiCoachTip",
    "currentRead",
    "conversationStage",
    "nextMoveAdvice",
    "expectedImpact",
    "didWell",
    "watchOut",
    "skills",
    "psychologicalTags",
  ],
} as const;

// ─────────────────────────────────────────────────────────────── Offline replies

export function localSuggestedMoves(input: Omit<AgentAnalysisInput, "userMessage">): SuggestedApproach[] {
  const themeLower = (input.theme || "").toLowerCase();

  if (
    themeLower.includes("burnout") ||
    themeLower.includes("overwork") ||
    themeLower.includes("exhaustion")
  ) {
    return [
      {
        id: `ai-suggest-burnout-1-${Date.now()}`,
        title: "Acknowledge Overwork & Offer Relief",
        detail: `I know you worked through the weekend negotiating with clients on this, ${input.memberName}. Let me take something off your plate right now so you can breathe.`,
        tag: "Burnout Defense",
        recommended: true,
        recognition: "Addresses deal fatigue directly and restores psychological safety.",
      },
      {
        id: `ai-suggest-burnout-2-${Date.now()}`,
        title: "Establish Sustainable Pace",
        detail:
          "Let's pause all non-essential administrative reporting for today. What is the most realistic target scope you can complete comfortably?",
        tag: "Capacity Validation",
        recommended: true,
        recognition: "Protects team bandwidth and prevents sales & HR burnout.",
      },
      {
        id: `ai-suggest-burnout-3-${Date.now()}`,
        title: "Push Direct Status Check",
        detail:
          "How much longer will it take to finish all remaining forecast updates before the review?",
        tag: "High Directive",
        recommended: false,
        recognition: "Risks worsening stress if ongoing fatigue is ignored.",
      },
    ];
  } else if (
    themeLower.includes("scope") ||
    themeLower.includes("triage") ||
    themeLower.includes("pipeline")
  ) {
    return [
      {
        id: `ai-suggest-scope-1-${Date.now()}`,
        title: "Descope Non-Critical Requirements",
        detail:
          "Let's focus on the core $1.2M enterprise contract for today, and defer secondary custom reporting clauses to Q4.",
        tag: "Pipeline De-escalation",
        recommended: true,
        recognition: "Trims non-essential terms to guarantee timely deal closure.",
      },
      {
        id: `ai-suggest-scope-2-${Date.now()}`,
        title: "Define Minimum Viable Scope",
        detail: `What is the single most critical account requirement we must deliver to stakeholders in 3 hours, ${input.memberName}?`,
        tag: "Strategic Triage",
        recommended: true,
        recognition: "Clarifies core priorities under tight revenue targets.",
      },
      {
        id: `ai-suggest-scope-3-${Date.now()}`,
        title: "Insist On Complete Deliverable",
        detail:
          "We cannot cut any target requirements from this forecast. You must find a way to close all deals today.",
        tag: "Rigid Target",
        recommended: false,
        recognition: "Creates friction when sales capacity is already exceeded.",
      },
    ];
  } else if (
    themeLower.includes("quality") ||
    themeLower.includes("accountability") ||
    themeLower.includes("compliance")
  ) {
    return [
      {
        id: `ai-suggest-quality-1-${Date.now()}`,
        title: "Root-Cause Compliance Analysis",
        detail: `Let's examine the compliance gap without assigning fault, ${input.memberName}. What failed in the candidate disclosure process?`,
        tag: "Systemic Root Cause",
        recommended: true,
        recognition: "Focuses on recruitment blockers rather than personal blame.",
      },
      {
        id: `ai-suggest-quality-2-${Date.now()}`,
        title: "Enforce Compliance Floor",
        detail:
          "I will not pressure you to sign off unverified hiring disclosures. What background checks do we need before onboarding?",
        tag: "Compliance Guardrail",
        recommended: true,
        recognition: "Upholds labor compliance standards and builds psychological safety.",
      },
      {
        id: `ai-suggest-quality-3-${Date.now()}`,
        title: "Bypass Audit For Speed",
        detail:
          "Can we just skip the background verification and onboard the sales recruits directly?",
        tag: "High Risk",
        recommended: false,
        recognition: "Exposes the organization to severe legal and regulatory liability.",
      },
    ];
  } else if (
    themeLower.includes("executive") ||
    themeLower.includes("alignment") ||
    themeLower.includes("revenue")
  ) {
    return [
      {
        id: `ai-suggest-exec-1-${Date.now()}`,
        title: "Shield Team & Frame Briefing",
        detail:
          "I will handle the VP of Revenue update directly so you can focus on client enablement. How should we summarize our deal forecast in 2 sentences?",
        tag: "Executive Shield",
        recommended: true,
        recognition: "Protects team focus while ensuring transparent executive revenue reporting.",
      },
      {
        id: `ai-suggest-exec-2-${Date.now()}`,
        title: "Clear Decision Ownership",
        detail: `Let me lock in our recommendation right now, ${input.memberName}, so we present a single, unified strategy to leadership.`,
        tag: "Decision Clarity",
        recommended: true,
        recognition: "Establishes decisive leadership and executive confidence.",
      },
      {
        id: `ai-suggest-exec-3-${Date.now()}`,
        title: "Escalate Delays Immediately",
        detail:
          "Should I inform the VP of Revenue right now that your team missed the deal target?",
        tag: "Escalation Threat",
        recommended: false,
        recognition: "Triggers defensiveness and destroys trust ahead of reviews.",
      },
    ];
  }

  return [
    {
      id: `ai-suggest-1-${Date.now()}`,
      title: "Validate Effort & Ask For Blockers",
      detail: `I see how hard you've been pushing on this, ${input.memberName}. What is the single biggest blocker I can clear for you right now?`,
      tag: "Empathy + Autonomy",
      recommended: true,
      recognition: "Acknowledges dedication and offers active support.",
    },
    {
      id: `ai-suggest-2-${Date.now()}`,
      title: "Propose Scope Reduction",
      detail:
        "Let's focus strictly on the core critical path for today and push non-essential deliverables to next sprint.",
      tag: "De-escalation",
      recommended: true,
      recognition: "Protects team bandwidth under deadline pressure.",
    },
    {
      id: `ai-suggest-3-${Date.now()}`,
      title: "Direct Deadline Alignment",
      detail:
        "We need this resolved before the executive sync. Can you commit to delivering the first draft in 90 minutes?",
      tag: "High Directive",
      recommended: false,
      recognition: "Pushes timeline urgency without addressing underlying stress.",
    },
  ];
}

/**
 * Intelligent local heuristic analyzer that generates context-aware,
 * persona-specific responses and dynamic psychological grading.
 */
export function runLocalHeuristicAnalysis(input: AgentAnalysisInput): AgentAnalysisResult {
  const text = input.userMessage.toLowerCase();
  const name = input.memberName;
  const historyCount = input.conversationHistory.length;
  const tags: AgentPsychologicalTag[] = [];

  // Psychological Pattern Detectors
  const isReassurance =
    /dont worry|don't worry|relax|no problem|take it easy|i'm here|got your back|its ok|it's ok|no stress|take a breath/.test(
      text,
    );
  const isEmpathetic =
    /thank|appreciate|help|support|understand|feel|listen|care|sorry|great job|effort|hard work|value|dedicated/.test(
      text,
    );
  const isBrokenScopeInquiry =
    /broken|scope|issue|problem|what happened|what's wrong|whats wrong|failing|error|pipeline|bug|feed|what is in/.test(
      text,
    );
  const isQuestion = /\?|how|what|why|where|can we|could you|opinion|thoughts|tell me|explain/.test(
    text,
  );
  const isDeadlineUrgency =
    /\b(immediately|urgent|asap|deadline|no excuses|hurry|no time|don't have time)\b/.test(text);
  const isBlame =
    /\b(your fault|blame you|why didn't you|you missed|you failed|your responsibility|you're late|careless|your mistake)\b/.test(
      text,
    );
  const isCollaborative = /\b(together|we|us|our|collaborate|team|let's|lets)\b/.test(text);
  const isCutScopeProposal =
    /cut|reduce|simplify|push|postpone|prioritize|core|defer|sprint|focus on/.test(text);

  // Build Psychological Tags
  if (isReassurance) {
    tags.push({
      label: "Psychological Safety & Reassurance",
      category: "safety",
      scoreEffect: "Fosters Safety & Relieves Stress",
      description:
        "Directly lowered interpersonal threat by offering emotional validation before demanding status.",
    });
  }

  if (isEmpathetic && !isReassurance) {
    tags.push({
      label: "Empathy & Appreciation",
      category: "empathy",
      scoreEffect: "Builds Strong Trust",
      description:
        "Acknowledged human effort and dedication, signaling high emotional intelligence.",
    });
  }

  if (isBrokenScopeInquiry) {
    tags.push({
      label: "Root-Cause Inquiry",
      category: "constructive",
      scoreEffect: "Eases Pressure & Focuses Problem",
      description: "Focused on technical & operational blockers rather than personal capability.",
    });
  }

  if (isCollaborative) {
    tags.push({
      label: "Shared Ownership",
      category: "constructive",
      scoreEffect: "Increases Team Alignment",
      description: "Framed challenge using inclusive team pronouns ('we') to reduce isolation.",
    });
  }

  if (isCutScopeProposal) {
    tags.push({
      label: "Scope De-escalation",
      category: "constructive",
      scoreEffect: "Reduces Stress & Clarifies Scope",
      description:
        "Protected bandwidth under time constraint by offering realistic scope trade-offs.",
    });
  }

  if (isDeadlineUrgency && !isReassurance && !isEmpathetic) {
    tags.push({
      label: "Urgency Bias",
      category: "warning",
      scoreEffect: "Elevates Pressure",
      description: "Pushed timeline pressure without acknowledging existing capacity limits.",
    });
  }

  if (isBlame) {
    tags.push({
      label: "Psychological Threat",
      category: "warning",
      scoreEffect: "Triggers Defensive Guarding",
      description:
        "Risk of triggering defensive withdrawal by attributing system issues to personal fault.",
    });
  }

  if (tags.length === 0) {
    tags.push({
      label: "Direct Professional Engagement",
      category: "tone",
      scoreEffect: "Neutral Impact",
      description: "Clear functional communication focused on immediate task execution.",
    });
  }

  // Calculate State Deltas
  const stressDelta =
    isReassurance || isCutScopeProposal
      ? -14
      : isEmpathetic || isBrokenScopeInquiry
        ? -8
        : isDeadlineUrgency || isBlame
          ? 12
          : -3;

  const trustDelta =
    isReassurance || isEmpathetic
      ? 10
      : isCollaborative || isCutScopeProposal
        ? 7
        : isBlame
          ? -12
          : 3;

  const updatedMood = isReassurance
    ? "Relieved & Receptive"
    : isEmpathetic
      ? "Appreciated"
      : isBlame
        ? "Defensive & Guarded"
        : isCutScopeProposal
          ? "Collaborative"
          : "Focused";

  const updatedBodyLanguage =
    isReassurance || isEmpathetic
      ? "Shoulders dropping, uncrossing arms and leaning forward with a slight nod"
      : isBlame
        ? "Arms crossed tightly, posture rigid, avoiding direct eye contact"
        : "Adjusting laptop screen, looking directly at you with focused attention";

  const updatedEyeContact =
    isReassurance || isEmpathetic
      ? "Direct, warm eye contact"
      : isBlame
        ? "Brief glance away, guarded"
        : "Attentive & engaged";

  // Persona Domain Knowledge Generator
  let characterReply = "";

  if (input.fallbackLines) {
    const l = input.fallbackLines;
    const said = new Set(
      input.conversationHistory.filter((h) => h.from === "them").map((h) => h.text),
    );
    const preferred = isBlame
      ? [l.blame, l.neutral]
      : isReassurance || isEmpathetic
        ? [l.warm, l.probe, l.neutral]
        : isQuestion || isBrokenScopeInquiry
          ? [l.probe, l.warm, l.neutral]
          : [l.neutral, l.probe];
    // Never repeat a line already said in this conversation.
    characterReply =
      preferred.find((x) => !said.has(x)) ??
      [l.probe, l.warm, l.neutral].find((x) => !said.has(x)) ??
      "…I think I've said what I needed to. What do you want to do?";
  } else if (name === "Priya") {
    // Senior Sales Director
    if (isBrokenScopeInquiry) {
      if (text.includes("scope") || text.includes("broken") || text.includes("deal")) {
        characterReply = `In the current deal pipeline, the enterprise procurement signoff and commission terms are stuck. The client's legal team flagged two indemnification clauses at midnight. If we temporarily approve the standard SLA and defer custom terms to Q4, the $1.2M contract closes today.`;
      } else {
        characterReply = `The core issue is that 14% of our forecasted revenue is delayed because the client's procurement director requested additional security compliance documentation at midnight. I've been working through the weekend on this.`;
      }
    } else if (isReassurance) {
      characterReply = `That honestly takes a huge weight off my shoulders. I was worried I'd be held solely responsible for the client procurement stall. Let me show you the two contract terms that need your signoff.`;
    } else if (isCutScopeProposal) {
      characterReply = `I completely agree. Dropping the custom SLA addendum saves us days of legal negotiation and lets us close the core $1.2M deal with the VP of Revenue today.`;
    } else if (isBlame) {
      characterReply = `I hear your frustration, but I flagged the client's slow procurement process 3 days ago. Blaming me for a corporate legal hold isn't going to sign the deal faster.`;
    } else if (historyCount > 3) {
      characterReply = `Based on what we've discussed, I can finalize the core contract terms in 45 minutes and give you the final revenue numbers for executive review.`;
    } else {
      characterReply = `Thanks for checking in directly. The prospect pipeline is intact; we just need executive sponsorship on the agreement before the presentation.`;
    }
  } else if (name === "Arjun") {
    // Head of Sales Ops & Strategy
    if (isBrokenScopeInquiry) {
      characterReply = `The main friction in our pipeline is the executive sales commission requirements. Stakeholders requested 4 custom bonus tiers at 11 PM. If we push those custom tiers to V2, our core Q3 sales incentive structure is 100% ready.`;
    } else if (isReassurance) {
      characterReply = `I really appreciate your calm perspective. Managing revenue forecasts while sales leads are strained has been tough. Let's align on what we present at the T-3 sync.`;
    } else if (isCutScopeProposal) {
      characterReply = `Spot on. I'll inform the VP of Revenue that we are locking down the core compensation structure today and deferring secondary commission tiers to next quarter.`;
    } else {
      characterReply = `My priority is protecting the team's momentum while ensuring leadership gets a clear, honest sales status report. How do you want to structure the revenue briefing?`;
    }
  } else if (name === "Kavita") {
    // Talent Acquisition & Compliance Lead
    if (isBrokenScopeInquiry) {
      characterReply = `The bottleneck is in our candidate background disclosure verification. We had a surge of 50 sales recruits. By isolating the verified profiles first, we eliminate the compliance backlog immediately.`;
    } else if (isReassurance) {
      characterReply = `Thank you. I was concerned we'd have to rush risky candidate onboarding without proper labor background checks. Giving us breathing room lets me complete a clean audit.`;
    } else {
      characterReply = `The hiring cohort is verified once we complete the background check disclosures. I'm ready to approve the onboarding batch whenever you give the signal.`;
    }
  } else if (name === "Maya") {
    // HR Business Partner
    if (isBrokenScopeInquiry) {
      characterReply = `The HR policy blocker is that the new retention incentive structure hasn't been finalized for regional teams. If we enforce the core policy for today's briefing, the compensation model is clean and fair.`;
    } else if (isReassurance) {
      characterReply = `That's such a relief to hear! I was double-checking every compliance policy clause because I didn't want ambiguity in employee reviews to hurt team morale.`;
    } else {
      characterReply = `The HR retention framework and policy docs are ready. I'll polish the executive summary so it highlights our retention metrics clearly.`;
    }
  } else {
    // Rehan (Head of L&D & Enablement) or default
    if (isBrokenScopeInquiry) {
      characterReply = `Our sales enablement LMS flagged 2 incomplete training modules for the new pitch deck. If we conduct live facilitation for the kickoff cohort today, we hit all learning impact goals.`;
    } else if (isReassurance) {
      characterReply = `Thanks for the reassurance. Facilitating global onboarding under tight deadlines gets intense, but knowing you value quality upskilling over rushed content gives me confidence.`;
    } else {
      characterReply = `I'm running the final enablement review now. As soon as the training cohort passes readiness checks, we are clear for launch.`;
    }
  }

  // Tone & Subtext Summarizer
  const perceivedTone = isReassurance
    ? "Empathetic, Reassuring & Supportive"
    : isEmpathetic
      ? "Validating & High-Trust"
      : isBrokenScopeInquiry
        ? "Constructive & Diagnostic"
        : isCutScopeProposal
          ? "Pragmatic & Solution-Oriented"
          : isBlame
            ? "High-Pressure & Accusatory"
            : "Direct & Professional";

  const subtextAnalysis = isReassurance
    ? "Candidate established psychological safety early, encouraging the team member to share root-cause vulnerabilities."
    : isBrokenScopeInquiry
      ? "Candidate directed focus toward systemic blockers, shielding the team from personal anxiety."
      : isCutScopeProposal
        ? "Candidate demonstrated strategic prioritization by balancing scope against hard deadline constraints."
        : isBlame
          ? "Candidate expressed frustration directly, which elevated defensive posture and increased risk of error."
          : "Candidate maintained clear task focus while keeping the conversation moving forward.";

  const aiCoachTip = isReassurance
    ? "Great leadership move! Now that psychological safety is established, lock in specific action items and timing."
    : isBrokenScopeInquiry
      ? "Solid diagnostic approach. Consider asking if they need additional resource support or scope reduction."
      : isCutScopeProposal
        ? "Good triage. Confirm everyone affected is aligned so there are no surprises later."
        : isBlame
          ? "Watch out: high pressure under stress can cause team members to hide critical flaws. Reframe toward team problem-solving."
          : "Keep probing for what they haven't said yet before you commit to a plan.";

  const currentRead =
    isReassurance || isEmpathetic
      ? `${name} feels recognized and is now willing to discuss the actual blocker.`
      : isBrokenScopeInquiry || isCutScopeProposal
        ? `${name} is engaging in constructive problem solving and evaluating trade-offs.`
        : isBlame
          ? `${name} feels guarded under pressure and is seeking reassurance before opening up.`
          : `${name} is engaged in active dialogue and processing your leadership input.`;

  const conversationStage =
    isReassurance || isEmpathetic
      ? "Emotion → Problem Solving"
      : isCutScopeProposal || isBrokenScopeInquiry
        ? "Triage → Strategy Alignment"
        : isBlame
          ? "Defensive → Safety Seeking"
          : "Rapport → Execution";

  const nextMoveAdvice =
    isReassurance || isEmpathetic
      ? "Explore process and pipeline gaps. Avoid discussing accountability yet."
      : isCutScopeProposal || isBrokenScopeInquiry
        ? "Lock down the core commitment and confirm executive presentation alignment."
        : isBlame
          ? "Validate effort first before pressing for timeline or status updates."
          : "Ask an open question to uncover the key account or operational blocker.";

  const expectedImpact =
    trustDelta > 0 && stressDelta <= 0
      ? "Builds Trust · Eases Pressure"
      : trustDelta > 0
        ? "Strengthens Relationship & Alignment"
        : stressDelta <= 0
          ? "Reduces Stress & Fosters Safety"
          : "Risks Defensive Guarding";

  const didWell: string[] = [];
  if (isEmpathetic || isReassurance) didWell.push("Validated effort & acknowledged stress");
  if (isQuestion || isBrokenScopeInquiry) didWell.push("Asked open, non-defensive questions");
  if (isCollaborative) didWell.push("Used inclusive team ownership ('we')");
  if (isCutScopeProposal) didWell.push("Offered realistic scope trade-offs");
  if (didWell.length === 0) didWell.push("Maintained clear professional focus");

  const watchOut = isBlame
    ? "High chance she will become defensive again if pushed on accountability before establishing safety."
    : "If you push accountability now, she may become guarded about unverified items.";

  const skills = {
    listening: Math.min(100, Math.max(50, 70 + (isEmpathetic ? 15 : 0) + (isQuestion ? 10 : 0))),
    empathy: Math.min(100, Math.max(50, 65 + (isReassurance || isEmpathetic ? 20 : -10))),
    coaching: Math.min(
      100,
      Math.max(40, 60 + (isBrokenScopeInquiry || isCutScopeProposal ? 20 : 0)),
    ),
    clarity: Math.min(100, Math.max(50, 75 + (isCollaborative ? 10 : 0))),
  };

  return {
    characterReply,
    psychologicalTags: tags,
    perceivedTone,
    subtextAnalysis,
    updatedMood,
    updatedBodyLanguage,
    updatedEyeContact,
    stressDelta,
    trustDelta,
    aiCoachTip,
    currentRead,
    conversationStage,
    nextMoveAdvice,
    expectedImpact,
    didWell,
    watchOut,
    skills,
  };
}
