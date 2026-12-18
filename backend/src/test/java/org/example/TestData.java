package org.example;

import org.example.entity.Landmark;
import org.example.entity.LandmarkType;
import org.example.entity.SavedRoute;
import org.example.entity.User;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.geom.MultiPolygon;
import org.locationtech.jts.geom.Point;
import org.locationtech.jts.geom.Polygon;
import org.locationtech.jts.geom.PrecisionModel;
import org.springframework.test.util.ReflectionTestUtils;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;

/** Small factory helpers shared by backend tests. */
public final class TestData {

    public static final GeometryFactory GEO = new GeometryFactory(new PrecisionModel(), 4326);

    private TestData() {
    }

    public static Point point(double lon, double lat) {
        return GEO.createPoint(new Coordinate(lon, lat));
    }

    public static MultiPolygon box(double lon, double lat, double halfW, double halfH) {
        Polygon p = GEO.createPolygon(new Coordinate[]{
                new Coordinate(lon - halfW, lat - halfH),
                new Coordinate(lon + halfW, lat - halfH),
                new Coordinate(lon + halfW, lat + halfH),
                new Coordinate(lon - halfW, lat + halfH),
                new Coordinate(lon - halfW, lat - halfH)
        });
        return GEO.createMultiPolygon(new Polygon[]{p});
    }

    public static User user(Long id, String name, String email, String passwordHash, String token) {
        User u = new User(name, email, passwordHash, token);
        ReflectionTestUtils.setField(u, "id", id);
        return u;
    }

    public static Landmark landmark(Long id, String name, double lon, double lat, String... photos) {
        return Landmark.builder()
                .id(id)
                .name(name)
                .description("Опис " + name)
                .fullDescription("Повний опис " + name)
                .architectureStyle("Бароко")
                .buildYear(1700)
                .category("Архітектура")
                .objectType(LandmarkType.BUILDING)
                .location(point(lon, lat))
                .photoUrls(new ArrayList<>(List.of(photos)))
                .visibilityRadiusMeters(120.0)
                .active(true)
                .build();
    }

    public static SavedRoute savedRoute(User user, String key, String title, String waypointsJson) {
        SavedRoute r = new SavedRoute();
        r.setUser(user);
        r.setRouteKey(key);
        r.setTitle(title);
        r.setDistance("1.2 км");
        r.setDuration("15 хв");
        r.setPreset(false);
        r.setWaypointsJson(waypointsJson);
        return r;
    }

    /** Same hashing as AuthController (SHA-256, lowercase hex). */
    public static String sha256(String raw) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(md.digest(raw.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}
