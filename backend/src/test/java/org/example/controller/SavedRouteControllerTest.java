package org.example.controller;

import org.example.entity.SavedRoute;
import org.example.entity.User;
import org.example.repository.SavedRouteRepository;
import org.example.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.example.TestData.savedRoute;
import static org.example.TestData.user;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.startsWith;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(SavedRouteController.class)
class SavedRouteControllerTest {

    private static final String AUTH = "Bearer tok";

    @Autowired
    private MockMvc mvc;

    @MockBean
    private SavedRouteRepository savedRouteRepository;

    @MockBean
    private UserRepository userRepository;

    private User owner;

    @BeforeEach
    void setUp() {
        owner = user(5L, "Owner", "owner@example.com", "hash", "tok");
        when(userRepository.findByAuthToken("tok")).thenReturn(Optional.of(owner));
        when(savedRouteRepository.save(any(SavedRoute.class))).thenAnswer(inv -> inv.getArgument(0));
    }

    // ------------------------------------------------------------------ auth

    @Test
    void everyEndpointRequiresAValidToken() throws Exception {
        when(userRepository.findByAuthToken("bad")).thenReturn(Optional.empty());

        mvc.perform(get("/api/routes/saved")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/routes/saved").header("Authorization", "Bearer bad"))
                .andExpect(status().isUnauthorized());
        mvc.perform(get("/api/routes/saved").header("Authorization", "tok"))
                .andExpect(status().isUnauthorized());
        mvc.perform(post("/api/routes/saved").contentType(MediaType.APPLICATION_JSON).content("{\"title\":\"x\"}"))
                .andExpect(status().isUnauthorized());
        mvc.perform(delete("/api/routes/saved/r1")).andExpect(status().isUnauthorized());

        verify(savedRouteRepository, never()).save(any());
        verify(savedRouteRepository, never()).deleteByUserIdAndRouteKey(any(), anyString());
    }

    // ------------------------------------------------------------------ list

    @Test
    void listsTheUsersRoutesWithParsedWaypoints() throws Exception {
        SavedRoute withRating = savedRoute(owner, "preset-classic", "Класична прогулянка",
                "[{\"id\":1,\"name\":\"Ратуша\"},{\"id\":2,\"name\":\"Опера\"}]");
        withRating.setRating("4.9");
        withRating.setPreset(true);
        SavedRoute brokenJson = savedRoute(owner, "saved-2", "Маршрут №2", "{not json");

        when(savedRouteRepository.findAllByUserIdOrderByCreatedAtDesc(5L)).thenReturn(List.of(withRating, brokenJson));

        mvc.perform(get("/api/routes/saved").header("Authorization", AUTH))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(2)))
                .andExpect(jsonPath("$[0].id").value("preset-classic"))
                .andExpect(jsonPath("$[0].title").value("Класична прогулянка"))
                .andExpect(jsonPath("$[0].rating").value("4.9"))
                .andExpect(jsonPath("$[0].isPreset").value(true))
                .andExpect(jsonPath("$[0].waypoints", hasSize(2)))
                .andExpect(jsonPath("$[0].waypoints[1].name").value("Опера"))
                .andExpect(jsonPath("$[1].rating").doesNotExist())
                .andExpect(jsonPath("$[1].waypoints", hasSize(0)));
    }

    @Test
    void emptyListForNewUser() throws Exception {
        when(savedRouteRepository.findAllByUserIdOrderByCreatedAtDesc(5L)).thenReturn(List.of());
        mvc.perform(get("/api/routes/saved").header("Authorization", AUTH))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(0)));
    }

    // ------------------------------------------------------------------ save

    @Test
    void createsRouteWithGeneratedKeyAndDefaults() throws Exception {
        when(savedRouteRepository.findByUserIdAndRouteKey(any(), anyString())).thenReturn(Optional.empty());

        mvc.perform(post("/api/routes/saved").header("Authorization", AUTH)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"  Маршрут №1  \"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id", startsWith("saved-")))
                .andExpect(jsonPath("$.title").value("Маршрут №1"))
                .andExpect(jsonPath("$.distance").value("—"))
                .andExpect(jsonPath("$.duration").value("—"))
                .andExpect(jsonPath("$.isPreset").value(false))
                .andExpect(jsonPath("$.waypoints", hasSize(0)));

        ArgumentCaptor<SavedRoute> saved = ArgumentCaptor.forClass(SavedRoute.class);
        verify(savedRouteRepository).save(saved.capture());
        assertThat(saved.getValue().getUser()).isSameAs(owner);
        assertThat(saved.getValue().getWaypointsJson()).isEqualTo("[]");
    }

    @Test
    void storesWaypointsAsJson() throws Exception {
        when(savedRouteRepository.findByUserIdAndRouteKey(5L, "my-route")).thenReturn(Optional.empty());

        mvc.perform(post("/api/routes/saved").header("Authorization", AUTH)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"id":" my-route ","title":"T","distance":"2 км","duration":"25 хв",
                                 "rating":"4.8","isPreset":true,
                                 "waypoints":[{"id":1,"name":"Ратуша","latitude":49.84,"longitude":24.03}]}
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value("my-route"))
                .andExpect(jsonPath("$.isPreset").value(true))
                .andExpect(jsonPath("$.waypoints[0].name").value("Ратуша"));

        ArgumentCaptor<SavedRoute> saved = ArgumentCaptor.forClass(SavedRoute.class);
        verify(savedRouteRepository).save(saved.capture());
        assertThat(saved.getValue().getRating()).isEqualTo("4.8");
        assertThat(saved.getValue().getWaypointsJson()).contains("\"name\":\"Ратуша\"");
    }

    @Test
    void savingTheSameKeyUpdatesTheExistingRow() throws Exception {
        SavedRoute existing = savedRoute(owner, "r1", "Old title", "[]");
        when(savedRouteRepository.findByUserIdAndRouteKey(5L, "r1")).thenReturn(Optional.of(existing));

        mvc.perform(post("/api/routes/saved").header("Authorization", AUTH)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"r1\",\"title\":\"New title\"}"))
                .andExpect(status().isCreated());

        ArgumentCaptor<SavedRoute> saved = ArgumentCaptor.forClass(SavedRoute.class);
        verify(savedRouteRepository).save(saved.capture());
        assertThat(saved.getValue()).isSameAs(existing);
        assertThat(existing.getTitle()).isEqualTo("New title");
    }

    @Test
    void titleIsRequired() throws Exception {
        mvc.perform(post("/api/routes/saved").header("Authorization", AUTH)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"   \"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Назва маршруту обов'язкова"));
        verify(savedRouteRepository, never()).save(any());
    }

    // ------------------------------------------------------------------ delete

    @Test
    void deletesOnlyWithinTheUsersRoutes() throws Exception {
        mvc.perform(delete("/api/routes/saved/preset-classic").header("Authorization", AUTH))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.deleted").value(true));
        verify(savedRouteRepository).deleteByUserIdAndRouteKey(5L, "preset-classic");
    }
}
