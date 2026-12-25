import { db, type CanvasNodeData } from './storage.ts';

export interface PlannedNode {
  tempId: string;
  label: string;
  nodeType: CanvasNodeData['nodeType'];
  content?: string;
  prompt?: string;
  duration?: number;
  aspectRatio?: string;
  resolution?: '480p' | '720p' | '1080p';
  x: number;
  y: number;
}

export interface PlannedEdge {
  sourceTempId?: string;
  existingSourceId?: string;
  targetTempId: string;
}

export interface AgentPlanResult {
  reply: string;
  nodes: PlannedNode[];
  edges: PlannedEdge[];
  autoRunVideoNodes?: boolean;
  fanOutBatch?: boolean;
}

const BATCH_STYLES_10 = [
  '校园蓝衬衫百褶裙穿搭，自然光教室走廊',
  '米白宽松卫衣休闲风，街头咖啡馆外景',
  '黑色皮夹克酷飒风，都市霓虹夜景',
  '驼色羊毛大衣极简风，秋日银杏大道',
  '法式碎花连衣裙优雅风，法式复古阳台',
  '运动机能风冲锋衣，户外山野清晨',
  '新中式盘扣套装，苏式园林水墨光影',
  '职场西装通勤干练风，现代落地窗写字楼',
  '复古牛仔外套美式街头，夕阳滑板公园',
  '丝绸晚礼服高级感，星光晚宴红毯',
];

const BATCH_COUNTRIES_10 = [
  '中国 · 普通话 · 上海外滩咖啡馆',
  '韩国 · 韩语 · 首尔弘大街头',
  '日本 · 日语 · 东京表参道',
  '美国 · 英语 · 纽约第五大道',
  '英国 · 英语 · 伦敦复古街角',
  '法国 · 法语 · 巴黎香榭丽舍',
  '泰国 · 泰语 · 曼谷夜市霓虹',
  '德国 · 德语 · 柏林极简艺术区',
  '西班牙 · 西班牙语 · 巴塞罗那阳光广场',
  '俄罗斯 · 俄语 · 莫斯科冬日雪景',
];

function parseLocalPlan(
  message: string,
  attachedNodes: Array<{ id: string; label: string; nodeType: string; mediaUrl?: string; prompt?: string }> = []
): AgentPlanResult {
  const isFanOut =
    message.includes('套') ||
    message.includes('国家') ||
    message.includes('语言') ||
    message.includes('批量') ||
    message.includes('并发') ||
    message.includes('10');

  const countMatch = message.match(/(\d+)\s*[段个条幕套种路]/);
  const defaultCount = isFanOut ? 10 : 3;
  const count = Math.max(2, Math.min(10, countMatch ? Number(countMatch[1]) : defaultCount));
  const durMatch = message.match(/(\d+)\s*[秒s]/i);
  const duration = Math.max(4, Math.min(30, durMatch ? Number(durMatch[1]) : 5));
  const aspectRatio =
    message.includes('竖屏') || message.includes('9:16') || message.includes('抖音')
      ? '9:16'
      : message.includes('3:4')
        ? '3:4'
        : message.includes('1:1')
          ? '1:1'
          : '16:9';
  const resolution: '480p' | '720p' | '1080p' = message.includes('1080')
    ? '1080p'
    : message.includes('480')
      ? '480p'
      : '720p';

  const refNode = attachedNodes.find((n) => n.nodeType === 'image' || n.nodeType === 'video') ?? attachedNodes[0];

  // Fan-out parallel batch mode (10-way e-commerce / localization)
  if (isFanOut) {
    const isCountry = message.includes('国家') || message.includes('语言') || message.includes('本地化');
    const presets = isCountry ? BATCH_COUNTRIES_10 : BATCH_STYLES_10;
    const nodes: PlannedNode[] = [];
    const edges: PlannedEdge[] = [];
    const tableRows: string[] = ['| 序号 | 分支内容 | 状态 |', '| --- | --- | --- |'];

    let rootRefTempId: string | undefined;
    if (!refNode) {
      rootRefTempId = 'ref-source';
      nodes.push({
        tempId: rootRefTempId,
        label: '商品/参考主图',
        nodeType: 'image',
        prompt: 'High-end commercial product photo on clean studio backdrop, 8k',
        aspectRatio,
        x: 60,
        y: 360,
      });
    }

    for (let i = 0; i < count; i++) {
      const styleLabel = presets[i % presets.length];
      const y = i * 190 + 40;
      const txtId = `batch-txt-${i + 1}`;
      const vidId = `batch-vid-${i + 1}`;
      const fullPrompt = `Keep exact subject consistency from reference. Scene ${i + 1}: ${styleLabel}. Cinematic ${resolution}, ${aspectRatio}, smooth motion.`;

      nodes.push({
        tempId: txtId,
        label: `分支 ${i + 1} · ${styleLabel.split('，')[0]}`,
        nodeType: 'prompt',
        prompt: fullPrompt,
        aspectRatio,
        x: 380,
        y,
      });

      if (refNode) {
        edges.push({ existingSourceId: refNode.id, targetTempId: txtId });
      } else if (rootRefTempId) {
        edges.push({ sourceTempId: rootRefTempId, targetTempId: txtId });
      }

      nodes.push({
        tempId: vidId,
        label: `批量视频 #${i + 1} (${duration}s)`,
        nodeType: 'video',
        prompt: fullPrompt,
        duration,
        aspectRatio,
        resolution,
        x: 740,
        y,
      });
      edges.push({ sourceTempId: txtId, targetTempId: vidId });

      tableRows.push(`| ${i + 1} | ${styleLabel} | ${message.includes('直接') || message.includes('开始') ? '已提交并发队列' : '待生成'} |`);
    }

    return {
      reply: `已为您创建 **${count} 路并行扇出批量工作流**（${resolution} · ${aspectRatio} · 每段 ${duration}s）${refNode ? `，已自动连接引用节点「${refNode.label}」` : ''}：\n\n${tableRows.join('\n')}`,
      nodes,
      edges,
      fanOutBatch: true,
      autoRunVideoNodes: message.includes('直接') || message.includes('自动') || message.includes('开始'),
    };
  }

  // Standard sequential storyboard -> video -> merge workflow
  const topic =
    message.replace(/帮我|请|生成|制作|做|一段|几段|\d+\s*[段个条幕]|\d+\s*[秒s]/gi, '').trim() ||
    '创意短片';

  const nodes: PlannedNode[] = [
    {
      tempId: 'script-1',
      label: `${topic} · 总剧本`,
      nodeType: 'script',
      content: `主题：${topic}\n总段数：${count} 段，每段 ${duration} 秒，${resolution} (${aspectRatio})。\n由 MuseFlow 许愿池 Agent 自动拆解分镜。`,
      x: 80,
      y: 180,
    },
  ];

  const edges: PlannedEdge[] = [];
  const videoTempIds: string[] = [];

  for (let i = 1; i <= count; i++) {
    const y = (i - 1) * 200 + 40;
    const promptId = `prompt-${i}`;
    const videoId = `video-${i}`;
    const shotPrompt = `Cinematic shot ${i} of ${count} for "${topic}", dramatic lighting, smooth camera movement, ultra-detailed, ${resolution}`;

    nodes.push({
      tempId: promptId,
      label: `分镜 ${i} 提示词`,
      nodeType: 'prompt',
      prompt: shotPrompt,
      aspectRatio,
      x: 420,
      y,
    });
    edges.push({ sourceTempId: 'script-1', targetTempId: promptId });
    if (refNode) {
      edges.push({ existingSourceId: refNode.id, targetTempId: promptId });
    }

    nodes.push({
      tempId: videoId,
      label: `视频片段 ${i} (${duration}s)`,
      nodeType: 'video',
      prompt: shotPrompt,
      duration,
      aspectRatio,
      resolution,
      x: 780,
      y,
    });
    edges.push({ sourceTempId: promptId, targetTempId: videoId });
    videoTempIds.push(videoId);
  }

  nodes.push({
    tempId: 'merge-1',
    label: `${topic} · 合成成片`,
    nodeType: 'merge',
    aspectRatio,
    resolution,
    x: 1140,
    y: 180,
  });

  for (const vid of videoTempIds) {
    edges.push({ sourceTempId: vid, targetTempId: 'merge-1' });
  }

  return {
    reply: `已为您规划「${topic}」工作流：1 个剧本、${count} 个分镜提示词、${count} 个视频节点（${duration}s · ${resolution} · ${aspectRatio}）以及 1 个合成节点，并已自动连线。`,
    nodes,
    edges,
    autoRunVideoNodes: message.includes('直接') || message.includes('自动') || message.includes('开始'),
  };
}

export async function runAgentChat(
  userMessage: string,
  canvasSummary?: { name: string; nodeCount: number },
  attachedNodes: Array<{ id: string; label: string; nodeType: string; mediaUrl?: string; prompt?: string }> = []
): Promise<AgentPlanResult> {
  const cfg = db.getAgentConfig();
  const enabledSkills = db.getSkills().filter((s) => s.enabled);

  if (cfg.activeProvider === 'local-planner' || !cfg.apiKey.trim()) {
    return parseLocalPlan(userMessage, attachedNodes);
  }

  const refContext = attachedNodes.length
    ? `\n用户引用的画布节点：${attachedNodes.map((n) => `[${n.nodeType}] ${n.label}`).join('、')}`
    : '';
  const systemInstruction = `${cfg.systemPrompt}
当前画布：${canvasSummary?.name ?? '未命名画布'}（已有 ${canvasSummary?.nodeCount ?? 0} 个节点）。${refContext}
已启用技能：${enabledSkills.map((s) => s.name).join('、') || '无'}。`;

  try {
    if (cfg.activeProvider === 'anthropic') {
      const base = cfg.baseUrl.replace(/\/$/, '') || 'https://api.anthropic.com';
      const resp = await fetch(`${base}/v1/messages`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-api-key': cfg.apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: cfg.model || 'claude-3-5-sonnet-latest',
          max_tokens: 1500,
          system: systemInstruction,
          messages: [{ role: 'user', content: userMessage }],
        }),
      });
      if (!resp.ok) throw new Error(`Anthropic HTTP ${resp.status}`);
      const data = (await resp.json()) as { content?: Array<{ text?: string }> };
      const text = data.content?.map((c) => c.text ?? '').join('\n') || '已完成分析';
      const fallback = parseLocalPlan(userMessage, attachedNodes);
      return { ...fallback, reply: text };
    }

    const base = cfg.baseUrl.replace(/\/$/, '') || 'https://api.openai.com/v1';
    const resp = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${cfg.apiKey}`,
      },
      body: JSON.stringify({
        model: cfg.model || 'gpt-4o-mini',
        messages: [
          { role: 'system', content: systemInstruction },
          { role: 'user', content: userMessage },
        ],
      }),
    });
    if (!resp.ok) throw new Error(`OpenAI HTTP ${resp.status}`);
    const data = (await resp.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const text = data.choices?.[0]?.message?.content || '已完成分析';
    const fallback = parseLocalPlan(userMessage, attachedNodes);
    return { ...fallback, reply: text };
  } catch (err) {
    const fallback = parseLocalPlan(userMessage, attachedNodes);
    return {
      ...fallback,
      reply: `远程模型调用失败（${err instanceof Error ? err.message : '未知错误'}），已自动切换为本地编排引擎：\n\n${fallback.reply}`,
    };
  }
}

export async function testAgentConnection(cfgInput: {
  activeProvider: string;
  baseUrl: string;
  apiKey: string;
  model: string;
}): Promise<{ ok: boolean; message: string }> {
  if (cfgInput.activeProvider === 'local-planner') {
    return { ok: true, message: '本地智能编排引擎就绪（无需 API Key）' };
  }
  if (!cfgInput.apiKey.trim()) {
    return { ok: false, message: '请先填写 API Key' };
  }
  try {
    if (cfgInput.activeProvider === 'anthropic') {
      const base = cfgInput.baseUrl.replace(/\/$/, '') || 'https://api.anthropic.com';
      const resp = await fetch(`${base}/v1/messages`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-api-key': cfgInput.apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: cfgInput.model || 'claude-3-5-sonnet-latest',
          max_tokens: 16,
          messages: [{ role: 'user', content: 'ping' }],
        }),
      });
      return resp.ok
        ? { ok: true, message: `Anthropic 接口连通正常 (${cfgInput.model})` }
        : { ok: false, message: `HTTP ${resp.status}` };
    }
    const base = cfgInput.baseUrl.replace(/\/$/, '') || 'https://api.openai.com/v1';
    const resp = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${cfgInput.apiKey}`,
      },
      body: JSON.stringify({
        model: cfgInput.model || 'gpt-4o-mini',
        max_tokens: 16,
        messages: [{ role: 'user', content: 'ping' }],
      }),
    });
    return resp.ok
      ? { ok: true, message: `OpenAI 兼容接口连通正常 (${cfgInput.model})` }
      : { ok: false, message: `HTTP ${resp.status}` };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : '连接失败' };
  }
}
