import OpenAI from "openai";
import readline from "readline";

const client = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

// Tools
async function getWeatherDetails(city = "") {
  const res = await fetch(
    `https://wttr.in/${encodeURIComponent(city)}?format=j1`,
  );
  const data = await res.json();
  const temp = data.current_condition[0].temp_C;
  const desc = data.current_condition[0].weatherDesc[0].value;
  return `${temp}°C, ${desc}`;
}

const TOOLS = [
  {
    name: "getWeatherDetails",
    description:
      "Get current weather for a city. Returns temperature and description.",
    parameters: { city: "Name of the city" },
    fn: getWeatherDetails,
    example: { input: "delhi", observation: "28°C, Sunny" },
  },
];

const toolsMap = Object.fromEntries(TOOLS.map((t) => [t.name, t.fn]));

const toolsDescription = TOOLS.map(
  (t) =>
    `- ${t.name}(${Object.keys(t.parameters).join(", ")}): ${t.description}`,
).join("\n");

const toolsExample = [
  `{ "type": "plan", "plan": "<reasoning>" }`,
  `{ "type": "action", "function": "<toolName>", "input": "<input>" }`,
  `{ "type": "observation", "observation": "<tool result>" }`,
  `{ "type": "output", "output": "<final answer>" }`,
].join("\n");

const SYSTEM_PROMPT = `
You are an AI agent that responds only in JSON format no extra text, no markdown, no multiple objects.

Rules:
1. Use tools when needed.
2. Never combine steps. One message = one step.
3. Action is always followed by observation.

Sequence: plan → action → (wait for observation) → output

Available Tools:
${toolsDescription}

Example (each line is a separate reply):
${toolsExample}
`;

async function chat(userInput) {
  const messages = [
    { role: "system", content: SYSTEM_PROMPT },
    { role: "user", content: userInput },
  ];

  while (true) {
    const response = await client.chat.completions.create({
      model: "gpt-4o-2024-11-20",
      messages,
    });

    const result = response.choices[0].message.content;
    messages.push({ role: "assistant", content: result });

    const call = JSON.parse(result);

    if (call.type === "plan") {
      console.log(`\n[Plan] ${call.plan}`);
    } else if (call.type === "action") {
      console.log(`⚙️  Action: ${call.function}("${call.input}")`);
      const fn = toolsMap[call.function];
      if (!fn) {
        console.error(`❌ Unknown tool: ${call.function}`);
        break;
      }
      const observation = await fn(call.input);
      console.log(`👁️  Observation: ${observation}`);
      const obs = { type: "observation", observation };
      messages.push({ role: "user", content: JSON.stringify(obs) });
    } else if (call.type === "output") {
      console.log(`🤖: ${call.output}\n`);
      break;
    }
  }
}

async function main() {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  const ask = (prompt) =>
    new Promise((resolve) => rl.question(prompt, resolve));

  console.log('AI Agent ready. Type "exit" to quit.\n');

  while (true) {
    const userInput = await ask("You: ");
    if (userInput.toLowerCase() === "exit") {
      rl.close();
      break;
    }
    await chat(userInput);
  }
}

main();
