export interface GuideTip {
    id: string;
    title: string;
    body: string;
}

export const SUPPORT_EMAIL = 'support@brookivka.app';
export const APP_VERSION = 'v1.0.0';

export const GUIDE_TIPS: GuideTip[] = [
    {
        id: 'ar',
        title: 'AR-розпізнавання пам’яток',
        body: 'Наведіть камеру на будівлю у вкладці CAM — нейромережа визначить локацію та відкриє її історію й AI-екскурсовода.',
    },
    {
        id: 'routes',
        title: 'Пішохідні маршрути',
        body: 'Натискайте на маркери на карті, щоб скласти власний маршрут, оптимізувати порядок точок або зберегти його у свій профіль.',
    },
    {
        id: 'guide',
        title: 'Персональний AI-гід',
        body: 'У картці будь-якої пам’ятки натисніть «Дізнатися більше», щоб розпитати гіда про легенди або попросити порадити маршрут.',
    },
];