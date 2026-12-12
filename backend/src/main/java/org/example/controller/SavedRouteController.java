package org.example.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.type.CollectionType;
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

    public static class SaveRouteRequest {
        private String id;
        private String title;
        private String distance;
        private String duration;
        private String rating;
        private Boolean isPreset;
        private List> waypoints;

        public String getId() { return id; }
        public void setId(String id) { this.id = id; }
        public String getTitle() { return title; }
        public void setTitle(String title) { this.title = title; }
        public String getDistance() { return distance; }
        public void setDistance(String distance) { this.distance = distance; }
        public String getDuration() { return duration; }
        public void setDuration(String duration) { this.duration = duration; }
        public String getRating() { return rating; }
        public void setRating(String rating) { this.rating = rating; }
        public Boolean getIsPreset() { return isPreset; }
        public void setIsPreset(Boolean isPreset) { this.isPreset = isPreset; }
        public List> getWaypoints() { return waypoints; }
        public void setWaypoints(List> waypoints) { this.waypoints = waypoints; }
    }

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

        if (request.getTitle() == null || request.getTitle().isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("message", "Назва маршруту обов'язкова"));
        }

        String routeKey = (request.getId() != null && !request.getId().isBlank())
                ? request.getId().trim()
                : "saved-" + UUID.randomUUID();

        User user = userOpt.get();
        SavedRoute entity = savedRouteRepository
                .findByUserIdAndRouteKey(user.getId(), routeKey)
                .orElseGet(SavedRoute::new);

        entity.setUser(user);
        entity.setRouteKey(routeKey);
        entity.setTitle(request.getTitle().trim());
        entity.setDistance(request.getDistance() != null ? request.getDistance() : "—");
        entity.setDuration(request.getDuration() != null ? request.getDuration() : "—");
        entity.setRating(request.getRating());
        entity.setPreset(Boolean.TRUE.equals(request.getIsPreset()));

        try {
            List> safeWaypoints =
                    request.getWaypoints() != null ? request.getWaypoints() : Collections.emptyList();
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

    @SuppressWarnings("unchecked")
    private List> parseWaypoints(String json) {
        if (json == null || json.isBlank()) {
            return Collections.emptyList();
        }
        try {
            CollectionType listType = objectMapper
                    .getTypeFactory()
                    .constructCollectionType(List.class, Map.class);
            return objectMapper.readValue(json, listType);
        } catch (Exception e) {
            return Collections.emptyList();
        }
    }
}