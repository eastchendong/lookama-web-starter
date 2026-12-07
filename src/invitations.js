const prompts = {
  wink: { mood: 'wink', line: '再试试这只？' },
  tilt: { mood: 'tilt', line: '我歪这边。你歪哪边？', direction: -1 },
  smile: { mood: 'peek', line: '我看别处。看你能不能憋住。', direction: 1 },
  browsUp: { mood: 'stare', line: '挑一下眉。就当我说了件离谱的事。' },
  gasp: { mood: 'stare', line: '嘴巴张成 O。假装刚撞见一个秘密。' },
  pout: { mood: 'peek', line: '嘴唇轻轻嘟一下。对，我在偷看。', direction: -1 },
  furrow: { mood: 'stern', line: '皱个眉，看起来像要审问我。' },
  peace: { handPose: true, mood: 'peek', line: '手放脸旁，比个耶？', direction: -1 },
  cheek: { handPose: true, mood: 'stare', line: '一只手托住脸颊，假装在等人。' },
  flower: { handPose: true, mood: 'stare', line: '两只手放脸颊两边，捧出一朵花。' },
  thumbsUp: { handPose: true, mood: 'peek', line: '脸边竖个大拇指。这张算你投的票。', direction: -1 },
  palm: { handPose: true, mood: 'stare', line: '抬一只手，手掌朝镜头。跟我打个招呼？' },
  point: { handPose: true, mood: 'peek', line: '脸边竖起一根食指。嘘，我等你说。', direction: 1 },
  heart: { handPose: true, mood: 'stare', line: '两只手在下巴前比个心，指尖和拇指碰在一起。' }
}

const invite = (action, overrides) => ({ action, ...prompts[action], ...overrides })
export const invitations = Object.keys(prompts).map(action => invite(action))
export const opening = invite('wink', { line: '欸，看我。你也眨一个？' })
export const isHandAction = action => prompts[action]?.handPose === true

export const reactions = {
  wink: {
    label: '回眨', lines: ['你还真接住了。', '我们有暗号了。'],
    next: invite('browsUp', { line: '这回试试眉毛。你能挑一下吗？' }), withHands: invite('peace')
  },
  tilt: {
    label: '歪头', lines: ['欸，你歪这边啊。', '学会了。'],
    next: invite('browsUp'), withHands: invite('cheek', { line: '那个角度不错。再用一只手托住脸？' })
  },
  smile: {
    label: '刚笑出来', lines: ['欸，笑了。', '刚才明明快憋住了。', '行，我先认输。'],
    next: invite('furrow', { line: '好，换个严肃脸。皱个眉给我看看？' }), withHands: invite('thumbsUp')
  },
  browsUp: { label: '挑眉', lines: ['这眉毛比我会说话。'], next: invite('gasp') },
  gasp: { label: '张嘴惊讶', lines: ['行，这个秘密有那么大。'], next: invite('pout') },
  pout: { label: '嘟嘴', lines: ['我差点也学你。'], next: invite('smile') },
  furrow: { label: '皱眉', lines: ['好好好，我全交代。'], next: invite('smile') },
  peace: { label: '脸旁比耶', lines: ['这个耶我接住了。'], next: invite('cheek', { line: '换个样子。一只手托腮，假装在等人。' }) },
  cheek: { label: '单手托腮', lines: ['欸，像在等我先开口。'], next: invite('flower', { line: '再借我另一只手。两手捧脸，开朵花？' }) },
  flower: { label: '双手捧脸', lines: ['好，这张有了。'], next: invite('wink', { line: '手可以放下了。换我眨一下。' }) },
  thumbsUp: { label: '竖大拇指', lines: ['收到一票赞成。'], next: invite('browsUp') },
  palm: { label: '举掌打招呼', lines: ['嗨。等会儿，还有一张。'], next: invite('heart') },
  point: { label: '竖食指', lines: ['好，话筒给你。'], next: invite('gasp') },
  heart: { label: '双手比心', lines: ['这颗心给你留着。'], next: invite('smile') }
}
