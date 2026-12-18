package org.example.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.example.dto.AiChatRequestDto;
import org.example.entity.SavedRoute;
import org.example.entity.User;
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
    private final RestTemplate restTemplate = new RestTemplate();
    private final ObjectMapper objectMapper = new ObjectMapper();

    public GroqGuideService(
            UserRepository userRepository,
            SavedRouteRepository savedRouteRepository
    ) {
        this.userRepository = userRepository;
        this.savedRouteRepository = savedRouteRepository;
    }

    public String askGuide(AiChatRequestDto request, String authHeader) {
        if (apiKey == null || apiKey.isBlank()) {
            throw new IllegalStateException("GROQ_API_KEY is not configured!");
        }

        boolean isEn = "en".equalsIgnoreCase(request.getLanguage());
        String savedRoutesSummary = buildSavedRoutesContext(authHeader, isEn);
        String suggestedRoutesSummary = (request.getSuggestedRoutesContext() != null && !request.getSuggestedRoutesContext().isBlank())
                ? request.getSuggestedRoutesContext().trim()
                : (isEn ? "no data" : "немає даних");

        String systemPrompt;
        if (isEn) {
            systemPrompt = String.format(
                    "You are a charismatic, engaging tour guide in Lviv for the Brookivka mobile app. " +
                            "Your MAIN task is to tell the tourist about the current landmark in English, concisely (3-5 sentences). " +
                            "Current landmark: %s. Base description from database: %s. " +
                            "Additional reference (use ONLY if the tourist asks about routes, walks, or what to see next): " +
                            "1) App recommended routes: %s. " +
                            "2) User's saved routes: %s.",
                    request.getLandmarkName(),
                    request.getContext() != null ? request.getContext() : "details pending",
                    suggestedRoutesSummary,
                    savedRoutesSummary
            );
        } else {
            systemPrompt = String.format(
                    "Ти — харизматичний, живий екскурсовод Львовом у мобільному додатку Brookivka. " +
                            "Твоя ГОЛОВНА задача — цікаво та лаконічно (3-5 речень) розповідати туристу українською мовою про поточну пам'ятку. " +
                            "Поточна пам'ятка: %s. Базовий опис із бази: %s. " +
                            "Додаткова довідка (використовуй ЛИШЕ якщо турист запитує про маршрути, прогулянки чи що подивитися далі, не нав'язуй сам): " +
                            "1) Рекомендовані маршрути додатку: %s. " +
                            "2) Збережені маршрути цього користувача: %s.",
                    request.getLandmarkName(),
                    request.getContext() != null ? request.getContext() : "інформація уточнюється",
                    suggestedRoutesSummary,
                    savedRoutesSummary
            );
        }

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

            String fallback = isEn
                    ? "Sorry, I could not generate a response."
                    : "Вибачте, не вдалося сформувати відповідь.";

            return root.path("choices")
                    .get(0)
                    .path("message")
                    .path("content")
                    .asText(fallback);
        } catch (Exception e) {
            e.printStackTrace();
            return isEn
                    ? "The guide is thinking for a moment. Please try again shortly!"
                    : "Зараз гід трохи задумався. Спробуйте запитати ще раз за мить!";
        }
    }

    private String buildSavedRoutesContext(String authHeader, boolean isEn) {
        if (authHeader == null || !authHeader.startsWith("Bearer ")) {
            return isEn ? "user is not authorized" : "користувач не авторизований";
        }
        String token = authHeader.substring(7).trim();
        if (token.isEmpty()) {
            return isEn ? "user is not authorized" : "користувач не авторизований";
        }

        Optional<User> userOpt = userRepository.findByAuthToken(token);
        if (userOpt.isEmpty()) {
            return isEn ? "user is not authorized" : "користувач не авторизований";
        }

        List<SavedRoute> routes = savedRouteRepository.findAllByUserIdOrderByCreatedAtDesc(userOpt.get().getId());
        if (routes.isEmpty()) {
            return isEn ? "user has no saved routes yet" : "у користувача поки немає збережених маршрутів";
        }

        List<String> descriptions = new ArrayList<>();
        for (SavedRoute r : routes) {
            String pointsText = extractWaypointNames(r.getWaypointsJson());
            String pointsLabel = isEn ? ", stops: " : ", точки: ";
            descriptions.add(String.format(
                    "\"%s\" (%s, %s%s)",
                    r.getTitle(),
                    r.getDistance(),
                    r.getDuration(),
                    pointsText.isEmpty() ? "" : pointsLabel + pointsText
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