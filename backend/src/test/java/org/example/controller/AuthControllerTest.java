package org.example.controller;

import org.example.entity.User;
import org.example.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import java.util.Optional;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.example.TestData.sha256;
import static org.example.TestData.user;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.matchesPattern;
import static org.hamcrest.Matchers.not;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(AuthController.class)
class AuthControllerTest {

    private static final String PASSWORD = "secret1";

    @Autowired
    private MockMvc mvc;

    @MockBean
    private UserRepository userRepository;

    @BeforeEach
    void saveAssignsId() {
        // Mimic JPA: a newly saved entity gets an id.
        when(userRepository.save(any(User.class))).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            if (u.getId() == null) {
                ReflectionTestUtils.setField(u, "id", 42L);
            }
            return u;
        });
    }

    private ResultActions postJson(String url, String json) throws Exception {
        return mvc.perform(post(url).contentType(MediaType.APPLICATION_JSON).content(json));
    }

    private User existingUser() {
        return user(7L, "Матвій", "matvii@example.com", sha256(PASSWORD), "old-token");
    }

    // ------------------------------------------------------------------ parameter sources

    static Stream<Arguments> registerValidationCases() {
        return Stream.of(
                Arguments.of("missing name", "{\"email\":\"a@b.com\",\"password\":\"secret1\"}", "Введіть ім'я"),
                Arguments.of("blank name", "{\"name\":\"  \",\"email\":\"a@b.com\",\"password\":\"secret1\"}", "Введіть ім'я"),
                Arguments.of("missing email", "{\"name\":\"A\",\"password\":\"secret1\"}", "Введіть електронну пошту"),
                Arguments.of("bad email", "{\"name\":\"A\",\"email\":\"not-an-email\",\"password\":\"secret1\"}", "Некоректний формат пошти"),
                Arguments.of("missing password", "{\"name\":\"A\",\"email\":\"a@b.com\"}", "Введіть пароль"),
                Arguments.of("short password", "{\"name\":\"A\",\"email\":\"a@b.com\",\"password\":\"12345\"}", "мінімум 6")
        );
    }

    static Stream<Arguments> loginValidationCases() {
        return Stream.of(
                Arguments.of("missing email", "{\"password\":\"secret1\"}", "Введіть електронну пошту"),
                Arguments.of("malformed email", "{\"email\":\"bad\",\"password\":\"secret1\"}", "Некоректний формат"),
                Arguments.of("missing password", "{\"email\":\"a@b.com\"}", "Введіть пароль"),
                Arguments.of("blank password", "{\"email\":\"a@b.com\",\"password\":\"   \"}", "Введіть пароль")
        );
    }

    static Stream<Arguments> profileValidationCases() {
        return Stream.of(
                Arguments.of("blank name", "{\"name\":\" \",\"email\":\"matvii@example.com\"}", "Ім'я не може бути порожнім"),
                Arguments.of("blank email", "{\"name\":\"M\",\"email\":\"\"}", "не може бути порожньою"),
                Arguments.of("bad email", "{\"name\":\"M\",\"email\":\"nope\"}", "Некоректний формат"),
                Arguments.of("whitespace password", "{\"name\":\"M\",\"email\":\"matvii@example.com\",\"newPassword\":\"       \"}", "лише з пробілів"),
                Arguments.of("short password", "{\"name\":\"M\",\"email\":\"matvii@example.com\",\"newPassword\":\"123\"}", "мінімум 6"),
                Arguments.of("same password", "{\"name\":\"M\",\"email\":\"matvii@example.com\",\"newPassword\":\"secret1\"}", "збігається з поточним")
        );
    }

    // ------------------------------------------------------------------ register

    @Nested
    class Register {

        @Test
        void createsUserAndReturnsTokenWithNormalisedEmail() throws Exception {
            when(userRepository.existsByEmailIgnoreCase("matvii@example.com")).thenReturn(false);

            postJson("/api/auth/register", """
                    {"name":"  Матвій  ","email":"  Matvii@Example.COM ","password":"secret1"}
                    """)
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.token", matchesPattern("[0-9a-f-]{36}")))
                    .andExpect(jsonPath("$.user.id").value(42))
                    .andExpect(jsonPath("$.user.name").value("Матвій"))
                    .andExpect(jsonPath("$.user.email").value("matvii@example.com"));

            ArgumentCaptor<User> saved = ArgumentCaptor.forClass(User.class);
            verify(userRepository).save(saved.capture());
            assertThat(saved.getValue().getPasswordHash()).isEqualTo(sha256(PASSWORD));
            assertThat(saved.getValue().getPasswordHash()).isNotEqualTo(PASSWORD);
            assertThat(saved.getValue().getAuthToken()).isNotBlank();
        }

        @Test
        void rejectsDuplicateEmailWith409() throws Exception {
            when(userRepository.existsByEmailIgnoreCase("matvii@example.com")).thenReturn(true);

            postJson("/api/auth/register", """
                    {"name":"M","email":"matvii@example.com","password":"secret1"}
                    """)
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.message", containsString("вже зареєстрований")));
            verify(userRepository, never()).save(any());
        }

        @ParameterizedTest(name = "{0}")
        @MethodSource("org.example.controller.AuthControllerTest#registerValidationCases")
        void validatesInput(String caseName, String body, String expectedMessage) throws Exception {
            postJson("/api/auth/register", body)
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.message", containsString(expectedMessage)));
            verify(userRepository, never()).save(any());
        }

        @Test
        void rejectsNameLongerThan50() throws Exception {
            String name = "a".repeat(51);
            postJson("/api/auth/register",
                    "{\"name\":\"" + name + "\",\"email\":\"a@b.com\",\"password\":\"secret1\"}")
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.message", containsString("максимум 50")));
        }

        @Test
        void rejectsPasswordLongerThan100() throws Exception {
            String pw = "x".repeat(101);
            postJson("/api/auth/register",
                    "{\"name\":\"A\",\"email\":\"a@b.com\",\"password\":\"" + pw + "\"}")
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.message", containsString("максимум 100")));
        }
    }

    // ------------------------------------------------------------------ login

    @Nested
    class Login {

        @Test
        void returnsNewTokenAndRotatesIt() throws Exception {
            User u = existingUser();
            when(userRepository.findByEmailIgnoreCase("matvii@example.com")).thenReturn(Optional.of(u));

            postJson("/api/auth/login", """
                    {"email":" MATVII@example.com ","password":"secret1"}
                    """)
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.token", not("old-token")))
                    .andExpect(jsonPath("$.user.email").value("matvii@example.com"));

            assertThat(u.getAuthToken()).isNotEqualTo("old-token");
            verify(userRepository).save(u);
        }

        @Test
        void unknownEmailIs404() throws Exception {
            when(userRepository.findByEmailIgnoreCase(anyString())).thenReturn(Optional.empty());
            postJson("/api/auth/login", "{\"email\":\"nobody@example.com\",\"password\":\"secret1\"}")
                    .andExpect(status().isNotFound());
        }

        @Test
        void wrongPasswordIs401() throws Exception {
            when(userRepository.findByEmailIgnoreCase(anyString())).thenReturn(Optional.of(existingUser()));
            postJson("/api/auth/login", "{\"email\":\"matvii@example.com\",\"password\":\"wrong-pass\"}")
                    .andExpect(status().isUnauthorized());
            verify(userRepository, never()).save(any());
        }

        @Test
        void googleOnlyAccountCannotUsePasswordLogin() throws Exception {
            User googleUser = user(8L, "G", "g@example.com", null, "t");
            when(userRepository.findByEmailIgnoreCase(anyString())).thenReturn(Optional.of(googleUser));
            postJson("/api/auth/login", "{\"email\":\"g@example.com\",\"password\":\"anything\"}")
                    .andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.message", containsString("Google")));
        }

        @ParameterizedTest(name = "{0}")
        @MethodSource("org.example.controller.AuthControllerTest#loginValidationCases")
        void validatesInput(String caseName, String body, String expectedMessage) throws Exception {
            postJson("/api/auth/login", body)
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.message", containsString(expectedMessage)));
        }
    }

    // ------------------------------------------------------------------ me

    @Nested
    class Me {

        @Test
        void returnsUserForValidToken() throws Exception {
            when(userRepository.findByAuthToken("tok")).thenReturn(Optional.of(existingUser()));
            mvc.perform(get("/api/auth/me").header("Authorization", "Bearer tok"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.user.id").value(7))
                    .andExpect(jsonPath("$.user.name").value("Матвій"));
        }

        @Test
        void missingHeaderIs401() throws Exception {
            mvc.perform(get("/api/auth/me")).andExpect(status().isUnauthorized());
        }

        @Test
        void nonBearerSchemeIs401() throws Exception {
            mvc.perform(get("/api/auth/me").header("Authorization", "Basic abc"))
                    .andExpect(status().isUnauthorized());
            verify(userRepository, never()).findByAuthToken(anyString());
        }

        @Test
        void unknownTokenIs401() throws Exception {
            when(userRepository.findByAuthToken("expired")).thenReturn(Optional.empty());
            mvc.perform(get("/api/auth/me").header("Authorization", "Bearer expired"))
                    .andExpect(status().isUnauthorized());
        }

        @Test
        void emptyBearerTokenIs401() throws Exception {
            mvc.perform(get("/api/auth/me").header("Authorization", "Bearer   "))
                    .andExpect(status().isUnauthorized());
            verify(userRepository, never()).findByAuthToken(anyString());
        }
    }

    // ------------------------------------------------------------------ profile

    @Nested
    class UpdateProfile {

        private ResultActions putProfile(String json) throws Exception {
            return mvc.perform(put("/api/auth/profile")
                    .header("Authorization", "Bearer tok")
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(json));
        }

        @BeforeEach
        void loggedIn() {
            when(userRepository.findByAuthToken("tok")).thenReturn(Optional.of(existingUser()));
        }

        @Test
        void updatesNameEmailAndPassword() throws Exception {
            when(userRepository.existsByEmailIgnoreCase("new@example.com")).thenReturn(false);

            putProfile("{\"name\":\" Новий \",\"email\":\"NEW@example.com\",\"newPassword\":\"another1\"}")
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.user.name").value("Новий"))
                    .andExpect(jsonPath("$.user.email").value("new@example.com"));

            ArgumentCaptor<User> saved = ArgumentCaptor.forClass(User.class);
            verify(userRepository).save(saved.capture());
            assertThat(saved.getValue().getPasswordHash()).isEqualTo(sha256("another1"));
        }

        @Test
        void keepingOwnEmailSkipsConflictCheck() throws Exception {
            putProfile("{\"name\":\"Матвій\",\"email\":\"Matvii@Example.com\"}")
                    .andExpect(status().isOk());
            verify(userRepository, never()).existsByEmailIgnoreCase(anyString());
        }

        @Test
        void emptyNewPasswordKeepsOldHash() throws Exception {
            putProfile("{\"name\":\"Матвій\",\"email\":\"matvii@example.com\",\"newPassword\":\"\"}")
                    .andExpect(status().isOk());
            ArgumentCaptor<User> saved = ArgumentCaptor.forClass(User.class);
            verify(userRepository).save(saved.capture());
            assertThat(saved.getValue().getPasswordHash()).isEqualTo(sha256(PASSWORD));
        }

        @Test
        void emailTakenByAnotherUserIs409() throws Exception {
            when(userRepository.existsByEmailIgnoreCase("taken@example.com")).thenReturn(true);
            putProfile("{\"name\":\"M\",\"email\":\"taken@example.com\"}")
                    .andExpect(status().isConflict());
            verify(userRepository, never()).save(any());
        }

        @ParameterizedTest(name = "{0}")
        @MethodSource("org.example.controller.AuthControllerTest#profileValidationCases")
        void validatesInput(String caseName, String body, String expectedMessage) throws Exception {
            putProfile(body)
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.message", containsString(expectedMessage)));
            verify(userRepository, never()).save(any());
        }

        @Test
        void requiresAuthentication() throws Exception {
            mvc.perform(put("/api/auth/profile").contentType(MediaType.APPLICATION_JSON)
                            .content("{\"name\":\"M\",\"email\":\"a@b.com\"}"))
                    .andExpect(status().isUnauthorized());

            when(userRepository.findByAuthToken("bad")).thenReturn(Optional.empty());
            mvc.perform(put("/api/auth/profile").header("Authorization", "Bearer bad")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"name\":\"M\",\"email\":\"a@b.com\"}"))
                    .andExpect(status().isUnauthorized());
        }
    }

    @Nested
    class DeleteAccount {

        @Test
        void deletesTheAuthenticatedUser() throws Exception {
            User u = existingUser();
            when(userRepository.findByAuthToken("tok")).thenReturn(Optional.of(u));

            mvc.perform(delete("/api/auth/profile").header("Authorization", "Bearer tok"))
                    .andExpect(status().isOk());
            verify(userRepository).delete(u);
        }

        @Test
        void missingHeaderIs401() throws Exception {
            mvc.perform(delete("/api/auth/profile")).andExpect(status().isUnauthorized());
            verify(userRepository, never()).delete(any());
        }

        @Test
        void unknownTokenIs404() throws Exception {
            when(userRepository.findByAuthToken("gone")).thenReturn(Optional.empty());
            mvc.perform(delete("/api/auth/profile").header("Authorization", "Bearer gone"))
                    .andExpect(status().isNotFound());
        }
    }

    @Nested
    class Google {

        @Test
        void missingIdTokenIs400() throws Exception {
            postJson("/api/auth/google", "{}")
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.message", containsString("Google token")));
        }

        @Test
        void malformedIdTokenIs401() throws Exception {
            // Not a JWT at all: parsing fails before any call to Google.
            postJson("/api/auth/google", "{\"idToken\":\"not-a-jwt\"}")
                    .andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.message").value("Недійсний токен Google"));
            verify(userRepository, never()).save(any());
        }

        @Test
        void garbageWithDotsIs401() throws Exception {
            postJson("/api/auth/google", "{\"idToken\":\"a.b.c\"}")
                    .andExpect(status().isUnauthorized());
            verify(userRepository, never()).save(any());
        }

        @Test
        void wellFormedTokenWithWrongIssuerAudienceAndExpiryIs401() throws Exception {
            // Valid JWT shape, but issuer, audience and expiry are wrong, so claim checks reject it.
            String forged = "eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9"
                    + ".eyJpc3MiOiJodHRwczovL2V2aWwuZXhhbXBsZSIsImF1ZCI6InNvbWVvbmUtZWxzZSIsInN1YiI6IjEiLCJlbWFpbCI6InhAZXZpbC5leGFtcGxlIiwiaWF0IjoxLCJleHAiOjJ9"
                    + ".c2lnbmF0dXJl";
            postJson("/api/auth/google", "{\"idToken\":\"" + forged + "\"}")
                    .andExpect(status().isUnauthorized());
            verify(userRepository, never()).save(any());
        }
    }
}
