package org.example.controller;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.example.entity.SavedRoute;
import org.example.entity.User;
import org.example.repository.SavedRouteRepository;
import org.example.repository.UserRepository;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.util.*;

@RestController
@RequestMapping("/api/routes/saved")
@CrossOrigin(origins = "*")
public class SavedRouteController {

    private final SavedRouteRepository savedRouteRepository;
    private final UserRepository userRepository;
    private final ObjectMapper objectMapper;

    public SavedRouteController(
            SavedRouteRepository savedRouteRepository,
            UserRepository userRepository,
            ObjectMapper objectMapper
    ) {
        this.savedRouteRepository = savedRouteRepository;
        this.userRepository = userRepository;
        this.objectMapper = objectMapper;
    }

    public record SaveRouteRequest(
            String id,
            String title,
            String distance,
            String duration,
            String rating,
            Boolean isPreset,
            List> waypoints
    ) {}

    @GetMapping
    public ResponseEntity<?> getSavedRoutes(
            @RequestHeader(value = "Authorization", required = false) String authHeader
    ) {
        Optional<User> userOpt = resolveUser(authHeader);
        if (userOpt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("message", "Потрібна авторизація для доступу до збережених маршрутів"));
        }

        List<SavedRoute> rows = savedRouteRepository.findAllByUserIdOrderByCreatedAtDesc(userOpt.get().getId());
        List> result = new ArrayList<>();

        for (SavedRoute row : rows) {
            List> waypoints = parseWaypoints(row.getWaypointsJson());
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("id", row.getRouteKey());
            item.put("title", row.getTitle());
            item.put("distance", row.getDistance());
            item.put("duration", row.getDuration());
            if (row.getRating() != null) {
                item.put("rating", row.getRating());
            }
            item.put("isPreset", row.isPreset());
            item.put("waypoints", waypoints);
            result.add(item);
        }

        return ResponseEntity.ok(result);
    }

    @PostMapping
    public ResponseEntity<?> saveRoute(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody SaveRouteRequest request
    ) {
        Optional<User> userOpt = resolveUser(authHeader);
        if (userOpt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("message", "Потрібна авторизація для збереження маршруту"));
        }

        if (request.title() == null || request.title().isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("message", "Назва маршруту обов'язкова"));
        }

        String routeKey = (request.id() != null && !request.id().isBlank())
                ? request.id().trim()
                : "saved-" + UUID.randomUUID();

        User user = userOpt.get();
        SavedRoute entity = savedRouteRepository
                .findByUserIdAndRouteKey(user.getId(), routeKey)
                .orElseGet(SavedRoute::new);

        entity.setUser(user);
        entity.setRouteKey(routeKey);
        entity.setTitle(request.title().trim());
        entity.setDistance(request.distance() != null ? request.distance() : "—");
        entity.setDuration(request.duration() != null ? request.duration() : "—");
        entity.setRating(request.rating());
        entity.setPreset(Boolean.TRUE.equals(request.isPreset()));

        try {
            List> safeWaypoints =
                    request.waypoints() != null ? request.waypoints() : Collections.emptyList();
            entity.setWaypointsJson(objectMapper.writeValueAsString(safeWaypoints));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("message", "Не вдалося серіалізувати точки маршруту"));
        }

        savedRouteRepository.save(entity);

        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of(
                "id", entity.getRouteKey(),
                "title", entity.getTitle(),
                "distance", entity.getDistance(),
                "duration", entity.getDuration(),
                "isPreset", entity.isPreset(),
                "waypoints", parseWaypoints(entity.getWaypointsJson())
        ));
    }

    @DeleteMapping("/{routeKey}")
    @Transactional
    public ResponseEntity<?> deleteSavedRoute(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable String routeKey
    ) {
        Optional<User> userOpt = resolveUser(authHeader);
        if (userOpt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("message", "Потрібна авторизація"));
        }

        savedRouteRepository.deleteByUserIdAndRouteKey(userOpt.get().getId(), routeKey);
        return ResponseEntity.ok(Map.of("deleted", true));
    }

    private Optional<User> resolveUser(String authHeader) {
        if (authHeader == null || !authHeader.startsWith("Bearer ")) {
            return Optional.empty();
        }
        String token = authHeader.substring(7).trim();
        if (token.isEmpty()) {
            return Optional.empty();
        }
        return userRepository.findByAuthToken(token);
    }

    private List> parseWaypoints(String json) {
        if (json == null || json.isBlank()) {
            return Collections.emptyList();
        }
        try {
            return objectMapper.readValue(json, new TypeReference<List>>() {});
        } catch (Exception e) {
            return Collections.emptyList();
        }
    }
}