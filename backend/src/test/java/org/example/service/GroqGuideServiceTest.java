package org.example.service;

import org.example.repository.LandmarkRepository;
import org.example.dto.AiChatRequestDto;
import org.example.entity.User;
import org.example.repository.SavedRouteRepository;
import org.example.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestTemplate;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.example.TestData.savedRoute;
import static org.example.TestData.user;
import static org.hamcrest.Matchers.allOf;
import static org.hamcrest.Matchers.containsString;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.jsonPath;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class GroqGuideServiceTest {

    private static final String URL = "https://groq.test/v1/chat/completions";
    private static final String OK_BODY =
            "{\"choices\":[{\"message\":{\"role\":\"assistant\",\"content\":\"Ратуша має вежу 65 м.\"}}]}";
    private static final String FALLBACK = "Зараз гід трохи задумався. Спробуйте запитати ще раз за мить!";

    private UserRepository userRepository;
    private SavedRouteRepository savedRouteRepository;
    private LandmarkRepository landmarkRepository;
    private GroqGuideService service;
    private MockRestServiceServer groq;

    @BeforeEach
    void setUp() {
        userRepository = mock(UserRepository.class);
        savedRouteRepository = mock(SavedRouteRepository.class);
        landmarkRepository = mock(LandmarkRepository.class);
        when(landmarkRepository.findAll()).thenReturn(List.of());
        service = new GroqGuideService(userRepository, savedRouteRepository, landmarkRepository);
        ReflectionTestUtils.setField(service, "apiKey", "test-key");
        ReflectionTestUtils.setField(service, "apiUrl", URL);
        ReflectionTestUtils.setField(service, "model", "test-model");

        RestTemplate restTemplate = (RestTemplate) ReflectionTestUtils.getField(service, "restTemplate");
        groq = MockRestServiceServer.bindTo(restTemplate).build();
    }

    private static AiChatRequestDto request(String landmark, String context, String message) {
        AiChatRequestDto dto = new AiChatRequestDto();
        dto.setLandmarkName(landmark);
        dto.setContext(context);
        dto.setUserMessage(message);
        return dto;
    }

    @Test
    void sendsModelPromptAndBearerKeyAndReturnsTheAnswer() {
        groq.expect(requestTo(URL))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("Authorization", "Bearer test-key"))
                .andExpect(jsonPath("$.model").value("test-model"))
                .andExpect(jsonPath("$.messages[0].role").value("system"))
                .andExpect(jsonPath("$.messages[0].content", allOf(
                        containsString("Поточна пам'ятка: Ратуша"),
                        containsString("Базовий опис із бази: Вежа 65 м"),
                        containsString("користувач не авторизований"),
                        containsString("Рекомендовані маршрути додатку: немає даних"))))
                .andExpect(jsonPath("$.messages[1].role").value("user"))
                .andExpect(jsonPath("$.messages[1].content").value("Яка висота?"))
                .andRespond(withSuccess(OK_BODY, MediaType.APPLICATION_JSON));

        String reply = service.askGuide(request("Ратуша", "Вежа 65 м", "Яка висота?"), null);

        assertThat(reply).isEqualTo("Ратуша має вежу 65 м.");
        groq.verify();
    }

    @Test
    void usesPlaceholderWhenContextIsMissingAndIncludesSuggestedRoutes() {
        AiChatRequestDto dto = request("Опера", null, "Що подивитись далі?");
        dto.setSuggestedRoutesContext("  «Класична прогулянка» (A -> B)  ");

        groq.expect(requestTo(URL))
                .andExpect(jsonPath("$.messages[0].content", allOf(
                        containsString("інформація уточнюється"),
                        containsString("Рекомендовані маршрути додатку: «Класична прогулянка» (A -> B).")
                )))
                .andRespond(withSuccess(OK_BODY, MediaType.APPLICATION_JSON));

        service.askGuide(dto, null);
        groq.verify();
    }

    @Test
    void includesTheUsersSavedRoutesWhenAuthenticated() {
        User u = user(5L, "U", "u@example.com", "h", "tok");
        when(userRepository.findByAuthToken("tok")).thenReturn(Optional.of(u));
        when(savedRouteRepository.findAllByUserIdOrderByCreatedAtDesc(5L)).thenReturn(List.of(
                savedRoute(u, "r1", "Маршрут №1", "[{\"name\":\"Ратуша\"},{\"name\":\"Опера\"},{\"id\":3}]"),
                savedRoute(u, "r2", "Порожній", "not json")
        ));

        groq.expect(requestTo(URL))
                .andExpect(jsonPath("$.messages[0].content", allOf(
                        containsString("\"Маршрут №1\" (1.2 км, 15 хв, точки: Ратуша -> Опера)"),
                        containsString("\"Порожній\" (1.2 км, 15 хв)"))))
                .andRespond(withSuccess(OK_BODY, MediaType.APPLICATION_JSON));

        service.askGuide(request("Ратуша", "c", "Які в мене маршрути?"), "Bearer tok");
        groq.verify();
    }

    @Test
    void authenticatedUserWithoutRoutes() {
        User u = user(5L, "U", "u@example.com", "h", "tok");
        when(userRepository.findByAuthToken("tok")).thenReturn(Optional.of(u));
        when(savedRouteRepository.findAllByUserIdOrderByCreatedAtDesc(5L)).thenReturn(List.of());

        groq.expect(requestTo(URL))
                .andExpect(jsonPath("$.messages[0].content",
                        containsString("у користувача поки немає збережених маршрутів")))
                .andRespond(withSuccess(OK_BODY, MediaType.APPLICATION_JSON));

        service.askGuide(request("Ратуша", "c", "?"), "Bearer tok");
        groq.verify();
    }

    @Test
    void unknownOrMalformedTokenIsTreatedAsGuest() {
        when(userRepository.findByAuthToken("expired")).thenReturn(Optional.empty());
        for (String header : new String[]{"Bearer expired", "Basic abc", "Bearer   "}) {
            groq.reset();
            groq.expect(requestTo(URL))
                    .andExpect(jsonPath("$.messages[0].content", containsString("користувач не авторизований")))
                    .andRespond(withSuccess(OK_BODY, MediaType.APPLICATION_JSON));
            service.askGuide(request("Ратуша", "c", "?"), header);
            groq.verify();
        }
        verify(savedRouteRepository, never()).findAllByUserIdOrderByCreatedAtDesc(anyLong());
    }

    // ------------------------------------------------------------------ English

    private static AiChatRequestDto english(String landmark, String context, String message) {
        AiChatRequestDto dto = request(landmark, context, message);
        dto.setLanguage("en");
        return dto;
    }

    @Test
    void englishRequestUsesEnglishPrompt() {
        groq.expect(requestTo(URL))
                .andExpect(jsonPath("$.messages[0].content", allOf(
                        containsString("tell the tourist about the current landmark in English"),
                        containsString("Current landmark: City Hall"),
                        containsString("Base description from database: Tower 65 m"),
                        containsString("App recommended routes: no data"),
                        containsString("User's saved routes: user is not authorized"))))
                .andRespond(withSuccess(OK_BODY, MediaType.APPLICATION_JSON));

        service.askGuide(english("City Hall", "Tower 65 m", "How tall?"), null);
        groq.verify();
    }

    @Test
    void englishPromptUsesEnglishPlaceholderAndRouteLabels() {
        User u = user(5L, "U", "u@example.com", "h", "tok");
        when(userRepository.findByAuthToken("tok")).thenReturn(Optional.of(u));
        when(savedRouteRepository.findAllByUserIdOrderByCreatedAtDesc(5L)).thenReturn(List.of(
                savedRoute(u, "r1", "Route 1", "[{\"name\":\"City Hall\"},{\"name\":\"Opera\"}]")));

        groq.expect(requestTo(URL))
                .andExpect(jsonPath("$.messages[0].content", allOf(
                        containsString("details pending"),
                        containsString("\"Route 1\" (1.2 км, 15 хв, stops: City Hall -> Opera)"))))
                .andRespond(withSuccess(OK_BODY, MediaType.APPLICATION_JSON));

        service.askGuide(english("Opera", null, "My routes?"), "Bearer tok");
        groq.verify();
    }

    @Test
    void englishUserWithoutRoutes() {
        User u = user(5L, "U", "u@example.com", "h", "tok");
        when(userRepository.findByAuthToken("tok")).thenReturn(Optional.of(u));
        when(savedRouteRepository.findAllByUserIdOrderByCreatedAtDesc(5L)).thenReturn(List.of());

        groq.expect(requestTo(URL))
                .andExpect(jsonPath("$.messages[0].content", containsString("user has no saved routes yet")))
                .andRespond(withSuccess(OK_BODY, MediaType.APPLICATION_JSON));

        service.askGuide(english("Opera", "c", "?"), "Bearer tok");
        groq.verify();
    }

    @Test
    void englishFallbacksAreInEnglish() {
        groq.expect(requestTo(URL)).andRespond(withServerError());
        assertThat(service.askGuide(english("Opera", "c", "?"), null))
                .isEqualTo("The guide is thinking for a moment. Please try again shortly!");

        groq.reset();
        groq.expect(requestTo(URL))
                .andRespond(withSuccess("{\"choices\":[{\"message\":{}}]}", MediaType.APPLICATION_JSON));
        assertThat(service.askGuide(english("Opera", "c", "?"), null))
                .isEqualTo("Sorry, I could not generate a response.");
    }

    @Test
    void unknownLanguageUsesUkrainianPrompt() {
        AiChatRequestDto dto = request("Ратуша", "c", "?");
        dto.setLanguage("de");
        groq.expect(requestTo(URL))
                .andExpect(jsonPath("$.messages[0].content", containsString("розповідати туристу українською мовою")))
                .andRespond(withSuccess(OK_BODY, MediaType.APPLICATION_JSON));

        service.askGuide(dto, null);
        groq.verify();
    }

    // ------------------------------------------------------------------ configuration & errors

    @Test
    void missingApiKeyFailsFast() {
        ReflectionTestUtils.setField(service, "apiKey", " ");
        assertThatThrownBy(() -> service.askGuide(request("Ратуша", "c", "?"), null))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("GROQ_API_KEY");
    }

    @Test
    void groqServerErrorReturnsFriendlyFallback() {
        groq.expect(requestTo(URL)).andRespond(withServerError());
        assertThat(service.askGuide(request("Ратуша", "c", "?"), null)).isEqualTo(FALLBACK);
    }

    @Test
    void unexpectedResponseShapeReturnsFriendlyFallback() {
        groq.expect(requestTo(URL)).andRespond(withSuccess("{\"error\":\"rate limited\"}", MediaType.APPLICATION_JSON));
        assertThat(service.askGuide(request("Ратуша", "c", "?"), null)).isEqualTo(FALLBACK);
    }

    @Test
    void choiceWithoutContentReturnsDefaultSentence() {
        groq.expect(requestTo(URL))
                .andRespond(withSuccess("{\"choices\":[{\"message\":{}}]}", MediaType.APPLICATION_JSON));
        assertThat(service.askGuide(request("Ратуша", "c", "?"), null))
                .isEqualTo("Вибачте, не вдалося сформувати відповідь.");
    }
}
