import { OutfitId, OutfitMeta } from '../types/sports';

export const DEFAULT_OUTFIT_ID: OutfitId = 'kill_bill';

export const OUTFIT_CATALOG: OutfitMeta[] = [
  {
    id: 'kill_bill',
    shaderIndex: 0,
    labelAr: 'كيل بل الأصفر',
    labelEn: 'Kill Bill',
    descAr: 'بدلة صفراء رياضية بخط أسود وكوتشي رياضي',
    descEn: 'Yellow tracksuit with black side stripe & sneakers',
    swatchPrimary: '#FACC15',
    swatchSecondary: '#111827',
    swatchAccent: '#FFFFFF',
  },
  {
    id: 'bruce_lee',
    shaderIndex: 1,
    labelAr: 'بروس لي',
    labelEn: 'Bruce Lee',
    descAr: 'جمبسوت ذهبي بخطين أسودين وكوتشي رياضي',
    descEn: 'Golden jumpsuit with twin black stripes & sneakers',
    swatchPrimary: '#F5B700',
    swatchSecondary: '#0A0B0E',
    swatchAccent: '#FFFFFF',
  },
  {
    id: 'taekwondo',
    shaderIndex: 2,
    labelAr: 'تايكوندو',
    labelEn: 'Taekwondo',
    descAr: 'دوبوك أبيض وحزام أسود وكوتشي تدريب أبيض',
    descEn: 'White dobok, black belt & white training sneakers',
    swatchPrimary: '#F3F4F6',
    swatchSecondary: '#111827',
    swatchAccent: '#94A3B8',
  },
  {
    id: 'wetsuit',
    shaderIndex: 3,
    labelAr: 'بدلة غطاس',
    labelEn: 'Wetsuit',
    descAr: 'نيوبرين كحلي بخطوط تركواز وكوتشي بحري خفيف',
    descEn: 'Matte navy neoprene with aqua seams & sport shoes',
    swatchPrimary: '#0F2233',
    swatchSecondary: '#22D3EE',
    swatchAccent: '#FFFFFF',
  },
  {
    id: 'base_skin',
    shaderIndex: 4,
    labelAr: 'الجلد البشري',
    labelEn: 'Human Skin',
    descAr: 'جلد بشري طبيعي مع شورت وتانك قطني وكوتشي رياضي',
    descEn: 'Natural human skin with cotton tank, shorts & sneakers',
    swatchPrimary: '#D9A787',
    swatchSecondary: '#E2E8F0',
    swatchAccent: '#475569',
  },
];

export function getOutfitMeta(id: OutfitId): OutfitMeta {
  return OUTFIT_CATALOG.find((o) => o.id === id) ?? OUTFIT_CATALOG[0];
}
