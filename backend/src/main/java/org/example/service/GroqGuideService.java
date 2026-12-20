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

        boolean isEnglish = "en".equalsIgnoreCase(
                request.getLanguage() != null ? request.getLanguage().trim() : ""
        );

        List<Landmark> allLandmarks = landmarkRepository.findAll();
        String availableLandmarksText = allLandmarks.isEmpty()
                ? (isEnglish ? "none" : "немає даних")
                : allLandmarks.stream()
                        .map(l -> l.getName() + (l.getBuildYear() != null ? " (" + l.getBuildYear() + ")" : ""))
                        .collect(Collectors.joining(", "));

        String savedRoutesSummary = buildSavedRoutesContext(authHeader, isEnglish);
        String suggestedRoutesSummary = resolveSuggestedRoutes(
                request.getSuggestedRoutesContext(),
                allLandmarks,
                isEnglish
        );

        String landmarkName = (request.getLandmarkName() != null && !request.getLandmarkName().isBlank())
                ? request.getLandmarkName().trim()
                : (isEnglish ? "Lviv" : "Львів");

        String systemPrompt;
        if (isEnglish) {
            String contextText = (request.getContext() != null && !request.getContext().isBlank())
                    ? request.getContext().trim()
                    : "details pending";

            systemPrompt = String.format(
                    "You are a charismatic, lively Lviv tour guide in the Brookivka mobile app. " +
                            "Your MAIN task is to tell the tourist about the current landmark in English concisely (3-5 sentences). " +
                            "STRICT RULE: mention and recommend ONLY landmarks from the app database: [%s]. " +
                            "Do NOT invent or mention any other Lviv landmarks outside this list! " +
                            "Current landmark: %s. Base description from database: %s. " +
                            "Additional reference (use ONLY if the tourist asks about routes, walks, or what to see next): " +
                            "1) App recommended routes: %s. " +
                            "2) User's saved routes: %s.",
                    availableLandmarksText,
                    landmarkName,
                    contextText,
                    suggestedRoutesSummary,
                    savedRoutesSummary
            );
        } else {
            String contextText = (request.getContext() != null && !request.getContext().isBlank())
                    ? request.getContext().trim()
                    : "інформація уточнюється";

            systemPrompt = String.format(
                    "Ти — харизматичний, живий екскурсовод Львовом у мобільному додатку Brookivka. " +
                            "Твоя ГОЛОВНА задача — цікаво та лаконічно (3-5 речень) розповідати туристу українською мовою про поточну пам'ятку. " +
                            "СУВОРЕ ПРАВИЛО: згадуй та рекомендуй ЛИШЕ ті пам'ятки, які є у базі додатку: [%s]. " +
                            "Категорично заборонено вигадувати або пропонувати інші пам'ятки Львова, яких немає у цьому списку! " +
                            "Поточна пам'ятка: %s. Базовий опис із бази: %s. " +
                            "Додаткова довідка (використовуй ЛИШЕ якщо турист запитує про маршрути, прогулянки чи що подивитися далі, не нав'язуй сам): " +
                            "1) Рекомендовані маршрути додатку: %s. " +
                            "2) Збережені маршрути цього користувача: %s.",
                    availableLandmarksText,
                    landmarkName,
                    contextText,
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

            String defaultAnswer = isEnglish
                    ? "Sorry, I could not generate a response."
                    : "Вибачте, не вдалося сформувати відповідь.";

            return root.path("choices")
                    .get(0)
                    .path("message")
                    .path("content")
                    .asText(defaultAnswer);
        } catch (Exception e) {
            e.printStackTrace();
            return isEnglish
                    ? "The guide is thinking for a moment. Please try again shortly!"
                    : "Зараз гід трохи задумався. Спробуйте запитати ще раз за мить!";
        }
    }

    private String resolveSuggestedRoutes(String clientSuggested, List<Landmark> landmarks, boolean isEnglish) {
        if (clientSuggested != null && !clientSuggested.isBlank()) {
            return clientSuggested.trim();
        }
        if (landmarks.size() < 2) {
            return isEnglish ? "no data" : "немає даних";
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

        return isEnglish
                ? String.format("«Classic Lviv Walk» (%s); «Historic Center» (%s)", classic, historic)
                : String.format("«Класична прогулянка Львовом» (%s); «Історичний центр» (%s)", classic, historic);
    }

    private String buildSavedRoutesContext(String authHeader, boolean isEnglish) {
        if (authHeader == null || !authHeader.startsWith("Bearer ")) {
            return isEnglish ? "user is not authorized" : "користувач не авторизований";
        }
        String token = authHeader.substring(7).trim();
        if (token.isEmpty()) {
            return isEnglish ? "user is not authorized" : "користувач не авторизований";
        }

        Optional<User> userOpt = userRepository.findByAuthToken(token);
        if (userOpt.isEmpty()) {
            return isEnglish ? "user is not authorized" : "користувач не авторизований";
        }

        List<SavedRoute> routes = savedRouteRepository.findAllByUserIdOrderByCreatedAtDesc(userOpt.get().getId());
        if (routes.isEmpty()) {
            return isEnglish
                    ? "user has no saved routes yet"
                    : "у користувача поки немає збережених маршрутів";
        }

        String stopsLabel = isEnglish ? ", stops: " : ", точки: ";
        List<String> descriptions = new ArrayList<>();
        for (SavedRoute r : routes) {
            String pointsText = extractWaypointNames(r.getWaypointsJson());
            descriptions.add(String.format(
                    "\"%s\" (%s, %s%s)",
                    r.getTitle(),
                    r.getDistance(),
                    r.getDuration(),
                    pointsText.isEmpty() ? "" : stopsLabel + pointsText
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