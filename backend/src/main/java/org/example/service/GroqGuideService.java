package org.example.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.example.dto.AiChatRequestDto;
import org.example.entity.Landmark;
import org.example.entity.SavedRoute;
import org.example.entity.User;
import org.example.repository.LandmarkRepository;
import org.example.repository.SavedRouteRepository;
import org.example.repository.UserRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;

@Service
public class GroqGuideService {

    @Value("${groq.api.key}")
    private String apiKey;

    @Value("${groq.api.url}")
    private String apiUrl;

    @Value("${groq.api.model}")
    private String model;

    private final UserRepository userRepository;
    private final SavedRouteRepository savedRouteRepository;
    private final LandmarkRepository landmarkRepository;
    private final RestTemplate restTemplate = new RestTemplate();
    private final ObjectMapper objectMapper = new ObjectMapper();

    public GroqGuideService(
            UserRepository userRepository,
            SavedRouteRepository savedRouteRepository,
            LandmarkRepository landmarkRepository
    ) {
        this.userRepository = userRepository;
        this.savedRouteRepository = savedRouteRepository;
        this.landmarkRepository = landmarkRepository;
    }

    public String askGuide(AiChatRequestDto request, String authHeader) {
        if (apiKey == null || apiKey.isBlank()) {
            throw new IllegalStateException("GROQ_API_KEY не налаштовано!");
        }

        List<Landmark> allLandmarks = landmarkRepository.findAll();
        String availableLandmarksText = allLandmarks.isEmpty()
                ? "список пам'яток порожній"
                : allLandmarks.stream()
                        .map(l -> l.getName() + (l.getBuildYear() != null ? " (" + l.getBuildYear() + ")" : ""))
                        .collect(Collectors.joining(", "));

        String savedRoutesSummary = buildSavedRoutesContext(authHeader);
        String suggestedRoutesSummary = resolveSuggestedRoutes(request.getSuggestedRoutesContext(), allLandmarks);

        String landmarkName = (request.getLandmarkName() != null && !request.getLandmarkName().isBlank())
                ? request.getLandmarkName().trim()
                : "Львів";
        String landmarkContext = (request.getContext() != null && !request.getContext().isBlank())
                ? request.getContext().trim()
                : "інформація уточнюється";

        String systemPrompt = String.format(
                "Ти — харизматичний, живий екскурсовод Львовом у мобільному додатку Brookivka. " +
                        "Відповідай українською мовою лаконічно (3-5 речень) і по суті. " +
                        "СУВОРЕ ПРАВИЛО: згадуй та рекомендуй ЛИШЕ ті пам'ятки, які є у базі додатку: [%s]. " +
                        "Категорично заборонено вигадувати або пропонувати інші пам'ятки Львова, яких немає у цьому списку! " +
                        "Поточна пам'ятка користувача: %s. Опис із бази: %s. " +
                        "Доступні маршрути (обов'язково розкажи про них, якщо користувач питає про маршрути, прогулянки або куди піти далі): " +
                        "1) Рекомендовані маршрути додатку: %s. " +
                        "2) Збережені маршрути цього користувача: %s.",
                availableLandmarksText,
                landmarkName,
                landmarkContext,
                suggestedRoutesSummary,
                savedRoutesSummary
        );

        Map<String, Object> body = Map.of(
                "model", model,
                "messages", List.of(
                        Map.of("role", "system", "content", systemPrompt),
                        Map.of("role", "user", "content", request.getUserMessage())
                )
        );

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.setBearerAuth(apiKey);

        var entity = new HttpEntity<>(body, headers);

        try {
            ResponseEntity<String> response = restTemplate.postForEntity(apiUrl, entity, String.class);
            JsonNode root = objectMapper.readTree(response.getBody());

            return root.path("choices")
                    .get(0)
                    .path("message")
                    .path("content")
                    .asText("Вибачте, не вдалося сформувати відповідь.");
        } catch (Exception e) {
            e.printStackTrace();
            return "Зараз гід трохи задумався. Спробуйте запитати ще раз за мить!";
        }
    }

    private String resolveSuggestedRoutes(String clientSuggested, List<Landmark> landmarks) {
        if (clientSuggested != null && !clientSuggested.isBlank()) {
            return clientSuggested.trim();
        }
        if (landmarks.size() < 2) {
            return "поки немає сформованих маршрутів";
        }

        String classic = landmarks.stream()
                .limit(4)
                .map(Landmark::getName)
                .collect(Collectors.joining(" -> "));

        String historic = landmarks.stream()
                .skip(Math.min(2, landmarks.size() - 2))
                .limit(3)
                .map(Landmark::getName)
                .collect(Collectors.joining(" -> "));

        return String.format(
                "«Класична прогулянка Львовом» (%s); «Історичний центр» (%s)",
                classic,
                historic
        );
    }

    private String buildSavedRoutesContext(String authHeader) {
        if (authHeader == null || !authHeader.startsWith("Bearer ")) {
            return "користувач не авторизований (порадь увійти в профіль та зберегти маршрут зірочкою на карті)";
        }
        String token = authHeader.substring(7).trim();
        if (token.isEmpty()) {
            return "користувач не авторизований";
        }

        Optional<User> userOpt = userRepository.findByAuthToken(token);
        if (userOpt.isEmpty()) {
            return "користувач не авторизований";
        }

        List<SavedRoute> routes = savedRouteRepository.findAllByUserIdOrderByCreatedAtDesc(userOpt.get().getId());
        if (routes.isEmpty()) {
            return "у користувача поки немає збережених маршрутів (можна зберегти будь-який маршрут зірочкою на вкладці Карта)";
        }

        List<String> descriptions = new ArrayList<>();
        for (SavedRoute r : routes) {
            String pointsText = extractWaypointNames(r.getWaypointsJson());
            descriptions.add(String.format(
                    "«%s» (%s, %s%s)",
                    r.getTitle(),
                    r.getDistance(),
                    r.getDuration(),
                    pointsText.isEmpty() ? "" : ", точки: " + pointsText
            ));
        }
        return String.join("; ", descriptions);
    }

    private String extractWaypointNames(String waypointsJson) {
        if (waypointsJson == null || waypointsJson.isBlank()) {
            return "";
        }
        try {
            JsonNode arr = objectMapper.readTree(waypointsJson);
            if (!arr.isArray()) return "";
            List<String> names = new ArrayList<>();
            for (JsonNode node : arr) {
                String name = node.path("name").asText("");
                if (!name.isBlank()) {
                    names.add(name);
                }
            }
            return String.join(" -> ", names);
        } catch (Exception e) {
            return "";
        }
    }
}