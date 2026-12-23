// Source lists sometimes label equipment, consumables or section headings as food.
// Keep their legacy IDs readable, but never offer them as ingredient choices.
const nonFoodNames = new Set([
  '工具',
  '必备',
  '主料',
  '辅料',
  '原料',
  '原则',
  '注',
  '直径',
  '可根据口味选择增加',
  '面食材料',
  '袋装螺蛳粉一包，其中应该包含',
  '冰箱',
  '布',
  '消毒纱布',
  '炭火或燃气',
  '小斧头',
  '披萨石',
  '配菜',
  '菜码',
  '菜类材料',
  '叶菜类蔬菜',
  '蔬菜',
  '肉类',
  '无骨肉',
  '肉',
  '混合馅',
  '炒料',
  '小料',
  '香料',
  '全香料',
  '风味调料',
]);
const supplies =
  /沸水锅|温水锅|炒锅|煎锅|平底锅|高压锅|砂锅|汤锅|煮锅|深锅|锅盖|锅铲|电饭|电炖|电饼铛|电磁炉|燃气灶|微波炉|烤箱|蒸箱|轻食机|烧烤炉|烤盘|烤网|面包机|厨房纸|吸油纸|铝箔|锡箔|锡纸|油纸|保鲜膜|密封袋|手套|温度计|厨房秤|厨房用夹|砧板|菜刀|水果刀|削皮刀|铲子|筷子|牙签|汤匙|漏勺|笊篱|量杯|杯子|定时器|秒表|搅拌机|料理机|搅拌器|擦丝器|擀面杖|捣药罐|滤网|刷子|防烫盘夹|蒸篦子|蒸架|蒸笼|煲汤盅|簸箕|(?:大|小|玻璃|不锈钢|耐热|深度的)碗|小铁盆|额外的盆|塑料盘|塑料盆|盘子|圆碟子|耐热盘|蒸鱼盘/;
const descriptions =
  /[、，,;；/]|或者|或|\bor\b|等.*[类包]|参见|例如|可选|按需|依据|牌|李大厨|老干妈|闽星|甘竹|安琪|百味来|丽滋|漓泉|炒菜料|肉香味|复配|料包|配料包|^\d|\*/i;
export function isIngredientName(name: string): boolean {
  const clean = name.trim();
  return (
    Boolean(clean) &&
    !nonFoodNames.has(clean) &&
    clean !== '盆' &&
    !supplies.test(clean) &&
    !descriptions.test(clean)
  );
}
