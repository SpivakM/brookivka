package org.example.repository;

import org.example.entity.Landmark;
import org.example.entity.LandmarkType;
import org.example.entity.SavedRoute;
import org.example.entity.User;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.boot.test.autoconfigure.orm.jpa.TestEntityManager;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.DockerImageName;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;
import static org.example.TestData.box;
import static org.example.TestData.point;

/**
 * Runs the real native PostGIS queries against a throwaway PostGIS container.
 * Skipped automatically when Docker is not available (e.g. on a laptop without Docker);
 * GitHub Actions runners have Docker, so CI always runs it.
 */
@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Testcontainers(disabledWithoutDocker = true)
class RepositoryIT {

    @Container
    static final PostgreSQLContainer<?> POSTGIS = new PostgreSQLContainer<>(
            DockerImageName.parse("postgis/postgis:16-3.4").asCompatibleSubstituteFor("postgres"));

    @DynamicPropertySource
    static void datasource(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGIS::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGIS::getUsername);
        registry.add("spring.datasource.password", POSTGIS::getPassword);
        registry.add("spring.jpa.hibernate.ddl-auto", () -> "create-drop");
        registry.add("spring.jpa.show-sql", () -> "false");
    }

    // Lviv, Ploshcha Rynok
    private static final double USER_LAT = 49.8418;
    private static final double USER_LNG = 24.0316;

    @Autowired
    private LandmarkRepository landmarkRepository;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private SavedRouteRepository savedRouteRepository;
    @Autowired
    private TestEntityManager em;

    private Landmark save(String name, double lng, double lat, LandmarkType type, boolean active, Double visibility) {
        Landmark l = Landmark.builder()
                .name(name)
                .description("d")
                .objectType(type)
                .location(point(lng, lat))
                .visibilityRadiusMeters(visibility)
                .active(active)
                .build();
        return landmarkRepository.save(l);
    }

    @BeforeEach
    void clean() {
        savedRouteRepository.deleteAll();
        userRepository.deleteAll();
        landmarkRepository.deleteAll();
    }

    // ------------------------------------------------------------------ nearby search

    @Test
    void nearbyReturnsActiveLandmarksInRadiusOrderedByDistance() {
        save("~110 m north", USER_LNG, USER_LAT + 0.001, LandmarkType.MONUMENT, true, 50.0);
        save("~30 m east", USER_LNG + 0.0004, USER_LAT, LandmarkType.SCULPTURE, true, 50.0);
        save("~5 km away", USER_LNG + 0.07, USER_LAT, LandmarkType.MONUMENT, true, 50.0);
        save("inactive", USER_LNG, USER_LAT + 0.0002, LandmarkType.MONUMENT, false, 50.0);
        em.flush();

        List<LandmarkRepository.NearbyLandmarkProjection> rows =
                landmarkRepository.findNearbyLandmarks(USER_LAT, USER_LNG, 200);

        assertThat(rows).extracting(LandmarkRepository.NearbyLandmarkProjection::getName)
                .containsExactly("~30 m east", "~110 m north");
        assertThat(rows.get(0).getDistanceMeters()).isBetween(20.0, 40.0);
        assertThat(rows.get(1).getDistanceMeters()).isBetween(100.0, 120.0);
        assertThat(rows.get(0).getLatitude()).isCloseTo(USER_LAT, within(1e-9));
    }

    @Test
    void bearingPointsFromUserToLandmark() {
        save("north", USER_LNG, USER_LAT + 0.001, LandmarkType.MONUMENT, true, 50.0);
        save("east", USER_LNG + 0.0015, USER_LAT, LandmarkType.MONUMENT, true, 50.0);
        em.flush();

        List<LandmarkRepository.NearbyLandmarkProjection> rows =
                landmarkRepository.findNearbyLandmarks(USER_LAT, USER_LNG, 500);

        var north = rows.stream().filter(r -> r.getName().equals("north")).findFirst().orElseThrow();
        var east = rows.stream().filter(r -> r.getName().equals("east")).findFirst().orElseThrow();
        assertThat(Math.min(north.getBearingDegrees(), 360 - north.getBearingDegrees())).isLessThan(2.0);
        assertThat(east.getBearingDegrees()).isCloseTo(90.0, within(2.0));
    }

    @Test
    void visibilityRadiusCanExtendTheSearchRadius() {
        save("far but very visible", USER_LNG, USER_LAT + 0.004, LandmarkType.MONUMENT, true, 600.0); // ~445 m
        save("far and small", USER_LNG, USER_LAT - 0.004, LandmarkType.MONUMENT, true, 50.0);
        em.flush();

        assertThat(landmarkRepository.findNearbyLandmarks(USER_LAT, USER_LNG, 100))
                .extracting(LandmarkRepository.NearbyLandmarkProjection::getName)
                .containsExactly("far but very visible");
    }

    @Test
    void buildingDistanceIsMeasuredToItsFootprint() {
        // Centre ~220 m north, but the footprint's southern edge is only ~110 m away.
        Landmark building = Landmark.builder()
                .name("big building")
                .objectType(LandmarkType.BUILDING)
                .location(point(USER_LNG, USER_LAT + 0.002))
                .footprint(box(USER_LNG, USER_LAT + 0.002, 0.0005, 0.001))
                .visibilityRadiusMeters(50.0)
                .active(true)
                .build();
        landmarkRepository.save(building);
        em.flush();

        List<LandmarkRepository.NearbyLandmarkProjection> rows =
                landmarkRepository.findNearbyLandmarks(USER_LAT, USER_LNG, 150);

        assertThat(rows).hasSize(1);
        assertThat(rows.get(0).getDistanceMeters()).isBetween(100.0, 125.0);
        assertThat(rows.get(0).getObjectType()).isEqualTo("BUILDING");
    }

    @Test
    void photosAreReturnedInOrder() {
        Landmark l = save("with photos", USER_LNG, USER_LAT, LandmarkType.MONUMENT, true, 50.0);
        l.getPhotoUrls().addAll(List.of("https://cdn/1.jpg", "https://cdn/2.jpg"));
        landmarkRepository.save(l);
        em.flush();

        var row = landmarkRepository.findNearbyLandmarks(USER_LAT, USER_LNG, 50).get(0);
        assertThat(row.getPhotoUrl()).isEqualTo("https://cdn/1.jpg");
        assertThat(row.getPhotoUrlsRaw()).isEqualTo("https://cdn/1.jpg|https://cdn/2.jpg");
    }

    @Test
    void nearbyReturnsEnglishColumns() {
        Landmark l = save("Ратуша", USER_LNG, USER_LAT, LandmarkType.BUILDING, true, 50.0);
        l.setNameEn("City Hall");
        l.setDescriptionEn("On Market Square");
        l.setCategoryEn("Architecture");
        landmarkRepository.save(l);
        em.flush();

        var row = landmarkRepository.findNearbyLandmarks(USER_LAT, USER_LNG, 50).get(0);
        assertThat(row.getName()).isEqualTo("Ратуша");
        assertThat(row.getNameEn()).isEqualTo("City Hall");
        assertThat(row.getDescriptionEn()).isEqualTo("On Market Square");
        assertThat(row.getCategoryEn()).isEqualTo("Architecture");
        assertThat(row.getFullDescriptionEn()).isNull();
    }

    // ------------------------------------------------------------------ users & routes

    @Test
    void userLookupsAreCaseInsensitiveAndByToken() {
        userRepository.save(new User("M", "matvii@example.com", "hash", "tok-1"));
        em.flush();

        assertThat(userRepository.findByEmailIgnoreCase("MATVII@example.com")).isPresent();
        assertThat(userRepository.existsByEmailIgnoreCase("Matvii@Example.com")).isTrue();
        assertThat(userRepository.findByAuthToken("tok-1")).isPresent();
        assertThat(userRepository.findByAuthToken("nope")).isEmpty();
    }

    @Test
    void savedRoutesAreScopedPerUser() {
        User a = userRepository.save(new User("A", "a@example.com", "h", "ta"));
        User b = userRepository.save(new User("B", "b@example.com", "h", "tb"));
        savedRouteRepository.save(route(a, "r1", "A1"));
        savedRouteRepository.save(route(a, "r2", "A2"));
        savedRouteRepository.save(route(b, "r1", "B1"));
        em.flush();

        assertThat(savedRouteRepository.findAllByUserIdOrderByCreatedAtDesc(a.getId())).hasSize(2);
        assertThat(savedRouteRepository.findByUserIdAndRouteKey(b.getId(), "r1"))
                .get().extracting(SavedRoute::getTitle).isEqualTo("B1");

        savedRouteRepository.deleteByUserIdAndRouteKey(a.getId(), "r1");
        em.flush();

        assertThat(savedRouteRepository.findAllByUserIdOrderByCreatedAtDesc(a.getId()))
                .extracting(SavedRoute::getRouteKey).containsExactly("r2");
        assertThat(savedRouteRepository.findByUserIdAndRouteKey(b.getId(), "r1")).isPresent();
    }

    private static SavedRoute route(User user, String key, String title) {
        SavedRoute r = new SavedRoute();
        r.setUser(user);
        r.setRouteKey(key);
        r.setTitle(title);
        r.setDistance("1 км");
        r.setDuration("10 хв");
        r.setWaypointsJson("[]");
        return r;
    }
}
