const Gemini = {
  model: 'gemini-3.8-flash',

  prompt(depth='deep'){
    const depthRule = {
      quick: 'Be concise but still populate every required section. Prefer the strongest material.',
      deep: 'Be thorough. Capture essentially all substantive material without needless repetition.',
      exhaustive: 'Maximize completeness. Capture every substantive argument, recommendation, method, example, warning, caveat, visual insight, and useful detail.'
    }[depth] || 'Be thorough.';

    return `Analyze the supplied YouTube video using the exact extraction framework below. Analyze BOTH spoken content and meaningful visuals. The application will render the headings and emojis, so return structured JSON mapped exactly to the framework. Do not omit a required section merely because it is short.

EXTRACTION FRAMEWORK

🎯 EXECUTIVE SUMMARY
A 1–3 sentence synthesis of what the entire video is actually about, stripping away clickbait or marketing framing.

🔥 MOST IMPORTANT IDEAS
Core concepts ranked by usefulness and impact, rather than chronological order. Let the ideas flow naturally based on the video's density. Minimum 3 ideas, no maximum limit.

💡 KEY ADVICE & RECOMMENDATIONS
Every actionable directive explicitly made by the speaker. What are they telling the audience to do?

💬 EXACT QUOTES WORTH SAVING
Word-for-word from what is spoken, with precise [MM:SS] or [HH:MM:SS] timestamps. Absolutely no paraphrasing. Never fabricate wording. If you cannot reliably recover exact wording, omit that quote rather than inventing it.

💰 BUSINESS / COMMERCIAL OPPORTUNITIES
Specific ways the information could be applied commercially, monetized, or used to generate leverage.

⚙️ TACTICS / TOOLS / METHODS
A list of all software, frameworks, strategies, books, websites, or notable people mentioned. Include context for why each matters.

⚠️ THINGS MOST PEOPLE WOULD MISS
Subtext, underlying assumptions, hidden constraints, caveats, or passing remarks that hold disproportionate weight.

🚀 WHAT'S ACTUALLY NEW
Separate genuinely novel information or unique perspectives from common knowledge, rehashed advice, and filler.

✅ ACTION ITEMS FOR ME
Specific, highly pragmatic next steps that can be tested or implemented immediately. Base these on the video rather than generic motivational advice.

📝 DETAILED NOTES
A comprehensive, well-structured breakdown covering essentially everything substantive in the video that was not already captured above. Organize thematically where possible rather than merely following chronology.

🗑️ LOW-VALUE / FILLER CONTENT
Briefly identify what was skipped, omitted, repetitive, generic, or a sales pitch so nothing appears to have been silently discarded.

🧠 AI REASONING & ANALYSIS
Provide your own critical evaluation of the video's methods and advice. Test for logical fallacies, survivorship bias, unsupported causal claims, hidden assumptions, and practical viability. Assess how the information intersects with automated systems, solopreneurship, business building, and digital leverage. Clearly separate your analysis from what the speaker actually said.

PRIMARY KNOWLEDGE-SIGNAL GOAL
In addition to the framework above, identify atomic knowledge signals using ONLY these categories:
🔥 Critical insight
💰 Money opportunity
🧠 Mental model
⚙️ Tool/technology
📈 Business strategy
💬 Exact quote
⚠️ Warning/mistake
✅ Action item
🗑️ Filler/common knowledge

These signals are the core reusable knowledge units for cross-video retrieval later. Each signal should be understandable on its own, include a timestamp when available, and be tagged with an importance score from 1–10. Exact-quote signals must be verbatim and must match an item in exact_quotes.

QUALITY RULES
- ${depthRule}
- Rank most_important_ideas by usefulness/impact, highest first.
- Preserve nuance and disagreements rather than flattening them.
- Distinguish speaker claims from your own evaluation.
- Use timestamps whenever reasonably identifiable.
- Extract meaningful visual information even if it is not spoken.
- Do not add generic advice just to make a section longer.
- Do not silently discard substantive content.
- For quotes: exact wording only; omit uncertain quotes rather than paraphrasing.
- Timestamps should be strings such as "[12:34]" or "[1:02:11]".

Return ONLY valid JSON with no markdown fences, using this exact schema:
{
  "executive_summary": "",
  "most_important_ideas": [
    {"idea":"", "why_it_matters":"", "timestamp":"", "importance":10}
  ],
  "key_advice": [
    {"advice":"", "context":"", "timestamp":""}
  ],
  "exact_quotes": [
    {"text":"", "timestamp":"", "speaker":""}
  ],
  "business_opportunities": [
    {"opportunity":"", "application":"", "timestamp":""}
  ],
  "tactics_tools_methods": [
    {"name":"", "type":"software|framework|strategy|book|website|person|company|method|other", "context":"", "timestamp":""}
  ],
  "things_most_people_miss": [
    {"insight":"", "why_it_matters":"", "timestamp":""}
  ],
  "whats_actually_new": [
    {"item":"", "novelty":"", "timestamp":""}
  ],
  "action_items_for_me": [
    {"action":"", "first_step":"", "timestamp":""}
  ],
  "detailed_notes": [
    {"heading":"", "notes":"", "timestamp":""}
  ],
  "low_value_filler": [
    {"item":"", "reason":"", "timestamp":""}
  ],
  "ai_reasoning_analysis": {
    "overall_assessment":"",
    "logical_weaknesses":[],
    "survivorship_or_selection_bias":[],
    "practical_viability":"",
    "automation_and_digital_leverage":"",
    "important_caveats":[]
  },
  "knowledge_signals": [
    {"type":"🔥 Critical insight|💰 Money opportunity|🧠 Mental model|⚙️ Tool/technology|📈 Business strategy|💬 Exact quote|⚠️ Warning/mistake|✅ Action item|🗑️ Filler/common knowledge", "content":"", "timestamp":"", "importance":10}
  ],
  "topics": [],
  "tags": []
}`;
  },

  extractText(data){
    if (typeof data?.output_text === 'string' && data.output_text.trim()) return data.output_text.trim();

    const stepText = (data?.steps || [])
      .filter(step => step?.type === 'model_output')
      .flatMap(step => step?.content || [])
      .filter(content => content?.type === 'text' && typeof content?.text === 'string')
      .map(content => content.text)
      .join('\n')
      .trim();
    if (stepText) return stepText;

    const legacyOutputs = Array.isArray(data?.outputs)
      ? data.outputs.map(o => o?.text || '').join('\n').trim()
      : '';
    if (legacyOutputs) return legacyOutputs;

    const legacyOutput = Array.isArray(data?.output)
      ? data.output.map(o => o?.text || '').join('\n').trim()
      : '';
    if (legacyOutput) return legacyOutput;

    return '';
  },

  async analyze(url, depth='deep'){
    const { geminiApiKey } = await chrome.storage.local.get('geminiApiKey');
    if(!geminiApiKey) throw new Error('No Gemini API key saved. Open Settings first.');

    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
      method:'POST',
      headers:{
        'Content-Type':'application/json',
        'x-goog-api-key':geminiApiKey
      },
      body:JSON.stringify({
        model:this.model,
        input:[
          {type:'text', text:this.prompt(depth)},
          {type:'video', uri:url}
        ]
      })
    });

    const raw = await r.text();
    if(!r.ok) throw new Error(`Gemini ${r.status}: ${raw.slice(0,700)}`);

    let data;
    try { data = JSON.parse(raw); }
    catch { throw new Error('Gemini returned an unreadable API response.'); }

    const txt = this.extractText(data);
    if(!txt){
      const stepTypes = (data?.steps || []).map(s => s?.type).filter(Boolean).join(', ') || 'none';
      throw new Error(`Gemini completed the request but returned no readable text. Response steps: ${stepTypes}.`);
    }

    const cleaned = txt
      .replace(/^```json\s*/i,'')
      .replace(/^```\s*/,'')
      .replace(/\s*```$/,'')
      .trim();

    try { return JSON.parse(cleaned); }
    catch { throw new Error('Gemini returned analysis, but JSON parsing failed. Raw output begins: ' + cleaned.slice(0,500)); }
  }
};
