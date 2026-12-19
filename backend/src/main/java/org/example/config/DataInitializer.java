package org.example.config;

import org.example.entity.Landmark;
import org.example.entity.LandmarkType;
import org.example.repository.LandmarkRepository;
import org.locationtech.jts.geom.*;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.util.List;

@Configuration
public class DataInitializer {

    private MultiPolygon createBoxFootprint(GeometryFactory factory, double lon, double lat, double halfWidthDeg, double halfHeightDeg) {
        Coordinate[] coords = new Coordinate[]{
                new Coordinate(lon - halfWidthDeg, lat - halfHeightDeg),
                new Coordinate(lon + halfWidthDeg, lat - halfHeightDeg),
                new Coordinate(lon + halfWidthDeg, lat + halfHeightDeg),
                new Coordinate(lon - halfWidthDeg, lat + halfHeightDeg),
                new Coordinate(lon - halfWidthDeg, lat - halfHeightDeg)
        };
        Polygon polygon = factory.createPolygon(coords);
        return factory.createMultiPolygon(new Polygon[]{polygon});
    }

    @Bean
    public CommandLineRunner initDatabase(LandmarkRepository repository) {
        return args -> {
            GeometryFactory factory = new GeometryFactory(new PrecisionModel(), 4326);

            if (repository.count() == 0) {
                Landmark ratusha = Landmark.builder()
                        .name("Львівська Ратуша")
                        .nameEn("Lviv City Hall")
                        .description("Адміністративна будівля в центрі Львова.")
                        .descriptionEn("Administrative building in the historic center of Lviv.")
                        .fullDescription("""
                                Львівська ратуша — адміністративна будівля у центральній частині Львова (на площі Ринок).
                                Протягом усього часу свого існування — місце розташування львівського міського самоврядування.
                                Сучасна вежа львівської ратуші має висоту 65 метрів і є найвищою в Україні.
                                З оглядового майданчика відкривається панорамний вигляд на історичний центр міста.
                                """)
                        .fullDescriptionEn("""
                                Lviv City Hall is the administrative building in the central part of Lviv on Rynok Square.
                                Throughout its history, it has served as the seat of the city council.
                                Its tower stands 65 meters tall, making it the highest town hall tower in Ukraine.
                                The observation deck offers a panoramic view of the historic city center.
                                """)
                        .architectureStyle("Неокласицизм")
                        .architectureStyleEn("Neoclassicism")
                        .buildYear(1835)
                        .category("Архітектура")
                        .categoryEn("Architecture")
                        .objectType(LandmarkType.BUILDING)
                        .location(factory.createPoint(new Coordinate(24.0316, 49.8418)))
                        .footprint(createBoxFootprint(factory, 24.0316, 49.8418, 0.00045, 0.00035))
                        .visibilityRadiusMeters(150.0)
                        .active(true)
                        .build();

                Landmark opera = Landmark.builder()
                        .name("Оперний Театр")
                        .nameEn("Lviv Opera House")
                        .description("Театр опери та балету імені Соломії Крушельницької.")
                        .descriptionEn("Solomiya Krushelnytska Theatre of Opera and Ballet.")
                        .fullDescription("""
                                Львівський національний академічний театр опери та балету імені Соломії Крушельницької.
                                Збудований наприкінці XIX століття за проєктом архітектора Зигмунта Ґорґолевського.
                                Споруда виконана у стилі неоренесансу та необароко, прикрашена багатим скульптурним декором.
                                """)
                        .fullDescriptionEn("""
                                The Lviv National Academic Theatre of Opera and Ballet named after Solomiya Krushelnytska.
                                Built at the end of the 19th century by architect Zygmunt Gorgolewski.
                                The building combines Neo-Renaissance and Neo-Baroque styles with rich sculptural decoration.
                                """)
                        .architectureStyle("Неоренесанс")
                        .architectureStyleEn("Neo-Renaissance")
                        .buildYear(1900)
                        .category("Культура")
                        .categoryEn("Culture")
                        .objectType(LandmarkType.BUILDING)
                        .location(factory.createPoint(new Coordinate(24.0263, 49.8440)))
                        .footprint(createBoxFootprint(factory, 24.0263, 49.8440, 0.00040, 0.00050))
                        .visibilityRadiusMeters(180.0)
                        .active(true)
                        .build();

                Landmark cathedral = Landmark.builder()
                        .name("Латинський Катедральний Собор")
                        .nameEn("Latin Cathedral")
                        .description("Головний католицький храм Львова.")
                        .descriptionEn("The main Roman Catholic cathedral in Lviv.")
                        .fullDescription("""
                                Архікатедральна базиліка Успіння Пресвятої Діви Марії — головний римсько-католицький храм України.
                                Будівництво розпочалося у другій половині XIV століття і тривало понад століття.
                                Собор поєднує в собі риси готики, бароко та ренесансу, відомий своїми унікальними каплицями.
                                """)
                        .fullDescriptionEn("""
                                The Archcathedral Basilica of the Assumption of the Blessed Virgin Mary is the main Roman Catholic church in Ukraine.
                                Construction began in the second half of the 14th century and lasted over a century.
                                The cathedral blends Gothic, Baroque, and Renaissance elements and is famous for its unique chapels.
                                """)
                        .architectureStyle("Готика / Бароко")
                        .architectureStyleEn("Gothic / Baroque")
                        .buildYear(1481)
                        .category("Релігія")
                        .categoryEn("Religion")
                        .objectType(LandmarkType.BUILDING)
                        .location(factory.createPoint(new Coordinate(24.0308, 49.8407)))
                        .footprint(createBoxFootprint(factory, 24.0308, 49.8407, 0.00042, 0.00025))
                        .visibilityRadiusMeters(120.0)
                        .active(true)
                        .build();

                Landmark boimChapel = Landmark.builder()
                        .name("Каплиця Боїмів")
                        .nameEn("Boim Chapel")
                        .description("Знаменита пам'ятка сакральної архітектури поруч із Латинським собором.")
                        .descriptionEn("A renowned monument of sacred architecture next to the Latin Cathedral.")
                        .fullDescription("""
                                Каплиця Боїмів — унікальна пам'ятка пізнього ренесансу (маньєризму), збудована як родинна усипальниця купецького роду Боїмів.
                                Західний фасад каплиці повністю вкритий вишуканим кам'яним різьбленням на біблійні сюжети.
                                Купол споруди увінчаний рідкісною скульптурою Христа, який сидить у тузі (Скорботний Христос).
                                """)
                        .fullDescriptionEn("""
                                The Boim Chapel is a unique Late Renaissance (Mannerist) monument built as a family tomb for the merchant Boim family.
                                Its western facade is completely covered with intricate stone carvings depicting biblical scenes.
                                The dome is crowned by a rare sculpture of the seated Christ in sorrow.
                                """)
                        .architectureStyle("Ренесанс / Маньєризм")
                        .architectureStyleEn("Renaissance / Mannerism")
                        .buildYear(1615)
                        .category("Релігія / Архітектура")
                        .categoryEn("Religion / Architecture")
                        .objectType(LandmarkType.BUILDING)
                        .location(factory.createPoint(new Coordinate(24.0311, 49.8407)))
                        .visibilityRadiusMeters(80.0)
                        .active(true)
                        .build();

                Landmark dominican = Landmark.builder()
                        .name("Домініканський Собор")
                        .nameEn("Dominican Cathedral")
                        .description("Величний бароковий костел із масивним еліптичним куполом.")
                        .descriptionEn("A grand Baroque church featuring a massive elliptical dome.")
                        .fullDescription("""
                                Церква Пресвятого Євхаристії (колишній костел Божого Тіла монастиря домініканців) — одна з найзначніших пам'яток бароко у Львові.
                                Монументальний фасад прикрашений гаслом «SOLI DEO HONOR ET GLORIA» («Єдиному Богу честь і слава»).
                                Інтер'єр вражає потужною еліптичною банею, яку підтримують 18 дерев'яних позолочених скульптур святих.
                                """)
                        .fullDescriptionEn("""
                                The Church of the Most Holy Eucharist (formerly the Dominican Corpus Christi Church) is one of Lviv's greatest Baroque landmarks.
                                Its monumental facade bears the Latin inscription 'SOLI DEO HONOR ET GLORIA' ('Honor and glory to God alone').
                                Inside, the grand elliptical dome is supported by 18 gilded wooden sculptures of saints.
                                """)
                        .architectureStyle("Бароко")
                        .architectureStyleEn("Baroque")
                        .buildYear(1759)
                        .category("Релігія")
                        .categoryEn("Religion")
                        .objectType(LandmarkType.BUILDING)
                        .location(factory.createPoint(new Coordinate(24.0344, 49.8415)))
                        .visibilityRadiusMeters(120.0)
                        .active(true)
                        .build();

                Landmark potockiPalace = Landmark.builder()
                        .name("Палац Потоцьких")
                        .nameEn("Potocki Palace")
                        .description("Розкішний французький палац кінця XIX століття.")
                        .descriptionEn("A lavish French-style palace from the late 19th century.")
                        .fullDescription("""
                                Палац графів Потоцьких — яскравий зразок архітектури зрілого історизму та французького неокласицизму.
                                Збудований за проєктом французького архітектора Луї д'Оверня на замовлення графа Альфреда II Потоцького.
                                Сьогодні тут розташована картинна галерея, а подвір'я палацу є популярним місцем для проведення мистецьких фестивалів.
                                """)
                        .fullDescriptionEn("""
                                The Potocki Palace is a striking example of historicist architecture and French Neoclassicism.
                                Designed by French architect Louis Dauvergne for Count Alfred II Potocki.
                                Today it houses an art gallery, and its courtyard is a popular venue for cultural festivals.
                                """)
                        .architectureStyle("Неокласицизм / Французьке Бароко")
                        .architectureStyleEn("Neoclassicism / French Baroque")
                        .buildYear(1880)
                        .category("Архітектура / Культура")
                        .categoryEn("Architecture / Culture")
                        .objectType(LandmarkType.BUILDING)
                        .location(factory.createPoint(new Coordinate(24.0269, 49.8379)))
                        .footprint(createBoxFootprint(factory, 24.0269, 49.8379, 0.00045, 0.00030))
                        .visibilityRadiusMeters(140.0)
                        .active(true)
                        .build();

                Landmark bernardine = Landmark.builder()
                        .name("Бернардинський Монастир")
                        .nameEn("Bernardine Monastery")
                        .description("Оборонний монастирський комплекс із розкішним бароковим інтер'єром.")
                        .descriptionEn("A fortified monastery complex with a lavish Baroque interior.")
                        .fullDescription("""
                                Комплекс монастиря бернардинів (нині церква Святого Андрія) у давнину розташовувався за межами міських стін і мав власну систему оборони.
                                Архітектура собору поєднує маньєризм та італійсько-нідерландський ренесанс.
                                Інтер'єр комплексу славиться багатими розписами стін, різьбленими вівтарями та старовинним органом.
                                """)
                        .fullDescriptionEn("""
                                The Bernardine Monastery complex (now St. Andrew's Church) historically stood outside the city walls and had its own fortification system.
                                Its architecture blends Mannerism with Italian-Dutch Renaissance influences.
                                The interior is celebrated for its rich frescoes, carved altars, and historic organ.
                                """)
                        .architectureStyle("Ренесанс / Бароко")
                        .architectureStyleEn("Renaissance / Baroque")
                        .buildYear(1630)
                        .category("Релігія / Оборонна архітектура")
                        .categoryEn("Religion / Defensive Architecture")
                        .objectType(LandmarkType.BUILDING)
                        .location(factory.createPoint(new Coordinate(24.0345, 49.8397)))
                        .visibilityRadiusMeters(130.0)
                        .active(true)
                        .build();

                repository.saveAll(List.of(
                        ratusha, opera, cathedral,
                        boimChapel, dominican, potockiPalace, bernardine
                ));
            } else {
                List<Landmark> existing = repository.findAll();
                for (Landmark l : existing) {
                    if (l.getObjectType() == null) l.setObjectType(LandmarkType.BUILDING);
                    if (l.getActive() == null) l.setActive(true);
                    if (l.getVisibilityRadiusMeters() == null) l.setVisibilityRadiusMeters(100.0);

                    if (l.getFootprint() == null && l.getLocation() != null) {
                        double lon = l.getLocation().getX();
                        double lat = l.getLocation().getY();
                        if ("Львівська Ратуша".equals(l.getName())) {
                            l.setFootprint(createBoxFootprint(factory, lon, lat, 0.00045, 0.00035));
                        } else if ("Оперний Театр".equals(l.getName())) {
                            l.setFootprint(createBoxFootprint(factory, lon, lat, 0.00040, 0.00050));
                        } else if ("Латинський Катедральний Собор".equals(l.getName())) {
                            l.setFootprint(createBoxFootprint(factory, lon, lat, 0.00042, 0.00025));
                        }
                    }

                    fillEnglishFieldsIfMissing(l);
                }
                repository.saveAll(existing);
            }
        };
    }

    private void fillEnglishFieldsIfMissing(Landmark l) {
        if (l.getNameEn() != null && !l.getNameEn().isBlank()) {
            return;
        }
        switch (l.getName()) {
            case "Львівська Ратуша" -> {
                l.setNameEn("Lviv City Hall");
                l.setDescriptionEn("Administrative building in the historic center of Lviv.");
                l.setFullDescriptionEn("Lviv City Hall is the administrative building in the central part of Lviv on Rynok Square. Throughout its history, it has served as the seat of the city council. Its tower stands 65 meters tall, making it the highest town hall tower in Ukraine. The observation deck offers a panoramic view of the historic city center.");
                l.setArchitectureStyleEn("Neoclassicism");
                l.setCategoryEn("Architecture");
            }
            case "Оперний Театр" -> {
                l.setNameEn("Lviv Opera House");
                l.setDescriptionEn("Solomiya Krushelnytska Theatre of Opera and Ballet.");
                l.setFullDescriptionEn("The Lviv National Academic Theatre of Opera and Ballet named after Solomiya Krushelnytska. Built at the end of the 19th century by architect Zygmunt Gorgolewski. The building combines Neo-Renaissance and Neo-Baroque styles with rich sculptural decoration.");
                l.setArchitectureStyleEn("Neo-Renaissance");
                l.setCategoryEn("Culture");
            }
            case "Латинський Катедральний Собор" -> {
                l.setNameEn("Latin Cathedral");
                l.setDescriptionEn("The main Roman Catholic cathedral in Lviv.");
                l.setFullDescriptionEn("The Archcathedral Basilica of the Assumption of the Blessed Virgin Mary is the main Roman Catholic church in Ukraine. Construction began in the second half of the 14th century and lasted over a century. The cathedral blends Gothic, Baroque, and Renaissance elements and is famous for its unique chapels.");
                l.setArchitectureStyleEn("Gothic / Baroque");
                l.setCategoryEn("Religion");
            }
            case "Каплиця Боїмів" -> {
                l.setNameEn("Boim Chapel");
                l.setDescriptionEn("A renowned monument of sacred architecture next to the Latin Cathedral.");
                l.setFullDescriptionEn("The Boim Chapel is a unique Late Renaissance (Mannerist) monument built as a family tomb for the merchant Boim family. Its western facade is completely covered with intricate stone carvings depicting biblical scenes. The dome is crowned by a rare sculpture of the seated Christ in sorrow.");
                l.setArchitectureStyleEn("Renaissance / Mannerism");
                l.setCategoryEn("Religion / Architecture");
            }
            case "Домініканський Собор" -> {
                l.setNameEn("Dominican Cathedral");
                l.setDescriptionEn("A grand Baroque church featuring a massive elliptical dome.");
                l.setFullDescriptionEn("The Church of the Most Holy Eucharist (formerly the Dominican Corpus Christi Church) is one of Lviv's greatest Baroque landmarks. Its monumental facade bears the Latin inscription 'SOLI DEO HONOR ET GLORIA' ('Honor and glory to God alone'). Inside, the grand elliptical dome is supported by 18 gilded wooden sculptures of saints.");
                l.setArchitectureStyleEn("Baroque");
                l.setCategoryEn("Religion");
            }
            case "Палац Потоцьких" -> {
                l.setNameEn("Potocki Palace");
                l.setDescriptionEn("A lavish French-style palace from the late 19th century.");
                l.setFullDescriptionEn("The Potocki Palace is a striking example of historicist architecture and French Neoclassicism. Designed by French architect Louis Dauvergne for Count Alfred II Potocki. Today it houses an art gallery, and its courtyard is a popular venue for cultural festivals.");
                l.setArchitectureStyleEn("Neoclassicism / French Baroque");
                l.setCategoryEn("Architecture / Culture");
            }
            case "Бернардинський Монастир" -> {
                l.setNameEn("Bernardine Monastery");
                l.setDescriptionEn("A fortified monastery complex with a lavish Baroque interior.");
                l.setFullDescriptionEn("The Bernardine Monastery complex (now St. Andrew's Church) historically stood outside the city walls and had its own fortification system. Its architecture blends Mannerism with Italian-Dutch Renaissance influences. The interior is celebrated for its rich frescoes, carved altars, and historic organ.");
                l.setArchitectureStyleEn("Renaissance / Baroque");
                l.setCategoryEn("Religion / Defensive Architecture");
            }
            default -> {}
        }
    }
}