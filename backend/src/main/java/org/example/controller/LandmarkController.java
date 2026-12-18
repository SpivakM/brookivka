package org.example.controller;

import lombok.RequiredArgsConstructor;
import org.example.dto.LandmarkResponseDto;
import org.example.entity.Landmark;
import org.example.entity.LandmarkType;
import org.example.repository.LandmarkRepository;
import org.example.service.LandmarkMediaService;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.Collections;
import java.util.List;

@RestController
@RequestMapping("/api/landmarks")
@CrossOrigin(origins = "*")
@RequiredArgsConstructor
public class LandmarkController {

    private final LandmarkRepository landmarkRepository;
    private final LandmarkMediaService landmarkMediaService;

    @GetMapping
    public ResponseEntity<List<LandmarkResponseDto>> getAllLandmarks(
            @RequestParam(defaultValue = "uk") String lang) {
        boolean isEn = "en".equalsIgnoreCase(lang);
        List<LandmarkResponseDto> dtos = landmarkRepository.findAll()
                .stream()
                .map(l -> toDto(l, isEn))
                .toList();
        return ResponseEntity.ok(dtos);
    }

    @GetMapping("/nearby")
    public ResponseEntity<List<LandmarkResponseDto>> getNearbyLandmarks(
            @RequestParam double lat,
            @RequestParam double lng,
            @RequestParam(defaultValue = "500") double radius,
            @RequestParam(defaultValue = "uk") String lang) {

        boolean isEn = "en".equalsIgnoreCase(lang);

        List<LandmarkResponseDto> dtos = landmarkRepository.findNearbyLandmarks(lat, lng, radius)
                .stream()
                .map(p -> {
                    List<String> photos = (p.getPhotoUrlsRaw() != null && !p.getPhotoUrlsRaw().isBlank())
                            ? List.of(p.getPhotoUrlsRaw().split("\\|"))
                            : Collections.emptyList();

                    return LandmarkResponseDto.builder()
                            .id(p.getId())
                            .name(pick(isEn, p.getNameEn(), p.getName()))
                            .description(pick(isEn, p.getDescriptionEn(), p.getDescription()))
                            .fullDescription(pick(isEn, p.getFullDescriptionEn(), p.getFullDescription()))
                            .architectureStyle(pick(isEn, p.getArchitectureStyleEn(), p.getArchitectureStyle()))
                            .buildYear(p.getBuildYear())
                            .photoUrl(p.getPhotoUrl())
                            .photoUrls(photos)
                            .category(pick(isEn, p.getCategoryEn(), p.getCategory()))
                            .latitude(p.getLatitude())
                            .longitude(p.getLongitude())
                            .objectType(p.getObjectType() != null ? LandmarkType.valueOf(p.getObjectType()) : LandmarkType.BUILDING)
                            .distanceMeters(p.getDistanceMeters())
                            .bearingDegrees(p.getBearingDegrees())
                            .visibilityRadiusMeters(p.getVisibilityRadiusMeters())
                            .build();
                })
                .toList();

        return ResponseEntity.ok(dtos);
    }

    @GetMapping("/s3-photos")
    public ResponseEntity<List<LandmarkMediaService.S3PhotoInfo>> getS3LandmarkPhotos() {
        return ResponseEntity.ok(landmarkMediaService.listAllS3LandmarkPhotos());
    }

    @PostMapping(value = "/{id}/photo", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<LandmarkResponseDto> uploadPhoto(
            @PathVariable Long id,
            @RequestParam("file") MultipartFile file,
            @RequestParam(defaultValue = "uk") String lang) {

        Landmark updated = landmarkMediaService.uploadLandmarkPhoto(id, file);
        return ResponseEntity.ok(toDto(updated, "en".equalsIgnoreCase(lang)));
    }

    @DeleteMapping("/{id}/photo")
    public ResponseEntity<LandmarkResponseDto> deletePhoto(
            @PathVariable Long id,
            @RequestParam(value = "url", required = false) String photoUrl,
            @RequestParam(defaultValue = "uk") String lang) {

        Landmark updated = landmarkMediaService.deleteLandmarkPhoto(id, photoUrl);
        return ResponseEntity.ok(toDto(updated, "en".equalsIgnoreCase(lang)));
    }

    private LandmarkResponseDto toDto(Landmark l, boolean isEn) {
        List<String> photos = l.getPhotoUrls() != null ? l.getPhotoUrls() : Collections.emptyList();
        String primaryPhoto = photos.isEmpty() ? null : photos.get(0);

        return LandmarkResponseDto.builder()
                .id(l.getId())
                .name(pick(isEn, l.getNameEn(), l.getName()))
                .description(pick(isEn, l.getDescriptionEn(), l.getDescription()))
                .fullDescription(pick(isEn, l.getFullDescriptionEn(), l.getFullDescription()))
                .architectureStyle(pick(isEn, l.getArchitectureStyleEn(), l.getArchitectureStyle()))
                .buildYear(l.getBuildYear())
                .photoUrl(primaryPhoto)
                .photoUrls(photos)
                .category(pick(isEn, l.getCategoryEn(), l.getCategory()))
                .latitude(l.getLocation().getY())
                .longitude(l.getLocation().getX())
                .objectType(l.getObjectType())
                .visibilityRadiusMeters(l.getVisibilityRadiusMeters())
                .build();
    }

    private String pick(boolean isEn, String en, String uk) {
        if (isEn && en != null && !en.isBlank()) {
            return en;
        }
        return uk;
    }
}